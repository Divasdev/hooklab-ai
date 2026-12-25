import type { IncomingMessage, ServerResponse } from 'node:http';

import type { AccountStatus } from '../types/plans.js';
import { getBillingConfig } from './billing/config.js';
import { isRecord } from './creatorContext.js';
import { isAppEvent, recordEvent } from './events.js';
import {
  getVisitor,
  quotaUnavailable,
  rememberBrowser,
  sendJson,
} from './http.js';
import { identify } from './identity.js';
import {
  getUpstashConfig,
  isWaitlistOpen,
  normalizeEmail,
  readUsage,
  saveWaitlistEmail,
  upstashPipeline,
} from './limits.js';

const waitlistAttemptsPerDay = 5;

/**
 * GET returns the visitor's plan and what is left of today's allowance. With a
 * sign-in that isn't valid any more it answers as for a guest.
 * POST `{ action: "waitlist", email }` stores an email for Pro updates.
 * POST `{ action: "event", event }` adds one to an anonymous daily count.
 * None of them calls the AI model.
 */
export const handleAccountRequest = async (
  request: IncomingMessage,
  response: ServerResponse,
  body: unknown,
): Promise<void> => {
  const visitor = getVisitor(request);
  rememberBrowser(request, response);

  if (request.method === 'GET') {
    const identity = await identify(visitor, request);
    const source = identity?.entitlement.source;
    const counters = await readUsage(identity?.visitor ?? visitor).catch(
      () => null,
    );
    if (!counters) return quotaUnavailable(response);
    const status: AccountStatus = {
      plan: identity?.visitor.plan ?? visitor.plan,
      ...counters,
      waitlistOpen: isWaitlistOpen(),
      billingOpen: getBillingConfig().open,
      ...(source === 'key' || source === 'subscription'
        ? { proSource: source }
        : {}),
      ...(identity?.unsure ? { planUnsure: true } : {}),
      ...(visitor.license
        ? { licenseExpiresAt: visitor.license.expiresAt }
        : {}),
      ...(visitor.licenseError ? { licenseError: visitor.licenseError } : {}),
    };
    sendJson(response, 200, status);
    return;
  }

  if (isRecord(body) && body.action === 'event') {
    if (!isAppEvent(body.event)) {
      sendJson(response, 400, { error: 'Unknown event.' });
      return;
    }
    await recordEvent(body.event, body.detail, visitor);
    sendJson(response, 200, { ok: true });
    return;
  }

  if (!isRecord(body) || body.action !== 'waitlist') {
    sendJson(response, 400, { error: 'Unknown account action.' });
    return;
  }

  const email = normalizeEmail(body.email);
  if (!email) {
    sendJson(response, 400, { error: 'Enter a valid email address.' });
    return;
  }

  const config = getUpstashConfig(process.env);
  if (!config || !isWaitlistOpen()) {
    sendJson(response, 503, { error: "The waitlist isn't open yet." });
    return;
  }
  const key = `hl:w:${new Date().toISOString().slice(0, 10)}:${visitor.id}`;
  const [attempts] = await upstashPipeline(config, [
    ['INCR', key],
    ['EXPIRE', key, 172_800, 'NX'],
  ]).catch(() => []);
  if (typeof attempts !== 'number') return quotaUnavailable(response);
  if (attempts > waitlistAttemptsPerDay) {
    sendJson(response, 429, { error: 'Too many tries. Come back tomorrow.' });
    return;
  }

  const outcome = await saveWaitlistEmail(
    email,
    typeof body.source === 'string' ? body.source : 'unknown',
  );

  if (outcome === 'saved') {
    sendJson(response, 200, { ok: true });
  } else if (outcome === 'closed') {
    sendJson(response, 503, { error: "The waitlist isn't open yet." });
  } else {
    sendJson(response, 502, { error: "Couldn't save that. Try again." });
  }
};
