import type { IncomingMessage, ServerResponse } from 'node:http';

import { isBillingPlan, type BillingProblem } from '../../types/billing.js';
import { isRecord } from '../creatorContext.js';
import { sendJson } from '../http.js';
import { checkSession } from '../session.js';
import { getBillingConfig } from './config.js';
import { ProviderError } from './provider.js';
import { readRazorpayWebhook } from './razorpay.js';
import {
  cancelSubscription,
  checkSubscription,
  getOverview,
  startSubscription,
} from './service.js';
import { getBillingStore, StoreError } from './store.js';

const answers: Record<BillingProblem, [status: number, error: string]> = {
  session: [401, 'Your session ended. Sign in again to continue.'],
  closed: [503, "Pro can't be bought here yet."],
  already_subscribed: [409, 'This account already has a subscription.'],
  too_many_checkouts: [429, 'Too many tries. Come back tomorrow.'],
  checked_just_now: [429, 'That was checked a moment ago.'],
  not_found: [404, "That subscription isn't there."],
  not_possible: [409, "The payment provider didn't accept that."],
  provider: [502, "The payment provider didn't answer. Try again."],
  unavailable: [503, "Your plan couldn't be loaded. Try again."],
};

const refuse = (response: ServerResponse, code: BillingProblem): void => {
  const [status, error] = answers[code];
  sendJson(response, status, { error, code });
};

const problemOf = (error: unknown): BillingProblem => {
  if (error instanceof StoreError) {
    return error.problem === 'subscription_not_found'
      ? 'not_found'
      : error.problem;
  }
  if (error instanceof ProviderError) {
    console.error(`[HookLab] ${error.message}`);
    return error.kind === 'refused' ? 'not_possible' : 'provider';
  }
  throw error;
};

const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/**
 * GET shows the prices, and for an account its subscription and payments.
 * POST `{ action: "start", plan }` answers `{ url }`, the payment page.
 * POST `{ action: "cancel" | "check", id }` answers with the new overview.
 *
 * Whose subscription it is comes from the verified session alone. Nothing here
 * can be told that a payment was made: only the provider can say that.
 */
export const handleBillingRequest = async (
  request: IncomingMessage,
  response: ServerResponse,
  body: unknown,
): Promise<void> => {
  const isRead = request.method === 'GET';
  const session = await checkSession(request, { strict: !isRead });
  if (!session.ok && session.reason === 'unreachable') {
    return refuse(response, 'unavailable');
  }
  if (!session.ok && (session.reason === 'invalid' || !isRead)) {
    return refuse(response, 'session');
  }

  try {
    const userId = session.ok ? session.userId : null;
    if (isRead || !userId) {
      return sendJson(response, 200, await getOverview(userId));
    }

    const { provider, offers, open } = getBillingConfig();
    const store = getBillingStore();
    const { action, plan, id } = isRecord(body) ? body : {};
    if (action === 'start') {
      if (!isBillingPlan(plan)) {
        return sendJson(response, 400, { error: 'Unknown plan.' });
      }
      const offer = offers.find((item) => item.plan === plan);
      if (!open || !provider || !store || !offer) {
        return refuse(response, 'closed');
      }
      const url = await startSubscription(userId, { provider, store, offer });
      return sendJson(response, 200, { url });
    }
    if (action !== 'cancel' && action !== 'check') {
      return sendJson(response, 400, { error: 'Unknown billing action.' });
    }
    if (typeof id !== 'string' || !uuid.test(id)) {
      return refuse(response, 'not_found');
    }
    if (!provider || !store) return refuse(response, 'closed');
    const run = action === 'cancel' ? cancelSubscription : checkSubscription;
    await run(userId, id, { provider, store });
    return sendJson(response, 200, await getOverview(userId));
  } catch (error) {
    refuse(response, problemOf(error));
  }
};

const largestMessage = 256 * 1024;

/**
 * A message from the payment provider. `body` must be exactly the bytes that
 * arrived: they are what was signed. Any status other than 2xx makes the
 * provider send it again later, so that is what a failure answers with.
 */
export const receiveWebhook = async (
  body: Uint8Array,
  header: (name: string) => string | null,
): Promise<{ status: number; reply: { ok: boolean; outcome: string } }> => {
  const answer = (status: number, outcome: string) => ({
    status,
    reply: { ok: status === 200, outcome },
  });
  const { webhookSecrets } = getBillingConfig();
  const store = getBillingStore();
  if (webhookSecrets.length === 0 || !store) {
    console.error(
      '[HookLab] A payment message came in, but billing is not set up.',
    );
    return answer(503, 'not_set_up');
  }
  if (body.byteLength > largestMessage) return answer(413, 'too_large');

  const read = readRazorpayWebhook({ body, header }, webhookSecrets);
  if (!read.ok) {
    console.error(`[HookLab] Payment message refused: ${read.reason}`);
    // Really from the provider, but not readable: the same bytes wouldn't be
    // later either, and too many failures make it stop sending for everyone.
    return answer(read.reason === 'signature' ? 401 : 200, read.reason);
  }
  const { event } = read;
  try {
    const outcome = await store.apply(event);
    if (outcome === 'mismatch' || outcome === 'unknown_subscription') {
      // For the owner to look at. A number at the provider, nothing personal.
      console.error(
        `[HookLab] ${event.kind}: ${outcome} (${event.subscriptionRef ?? 'none'})`,
      );
    }
    return answer(200, outcome);
  } catch {
    console.error(`[HookLab] ${event.kind} could not be saved.`);
    return answer(503, 'not_saved');
  }
};
