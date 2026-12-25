import { sessionHeader } from '../lib/sessionHeader';
import type {
  BillingOverview,
  BillingPlan,
  BillingProblem,
} from '../types/billing';
import { isRecord } from './api';
import { askCloud } from './cloud';

const messages: Record<BillingProblem | 'offline' | 'other', string> = {
  session: 'Your session ended. Sign in again to continue.',
  closed: "Pro can't be bought here yet.",
  already_subscribed:
    'This account already has a subscription, or paid time left from one.',
  too_many_checkouts:
    'You opened the payment page many times today. Try again tomorrow.',
  checked_just_now: 'That was checked a moment ago. Give it a few seconds.',
  not_found: "That subscription isn't there any more.",
  not_possible:
    'Razorpay refused that. Nothing was changed. Try again in a few minutes.',
  provider: "Razorpay didn't answer. Nothing was changed. Try again.",
  unavailable: "We couldn't load your plan. Try again.",
  offline: "Couldn't reach HookLab. Check your connection and try again.",
  other: 'Something went wrong on our end. Try again.',
};

/** A billing step that didn't work, with a message for the creator. */
export class BillingError extends Error {
  constructor(readonly problem: keyof typeof messages) {
    super(messages[problem]);
    this.name = 'BillingError';
  }
}

const isProblem = (value: unknown): value is BillingProblem =>
  typeof value === 'string' && Object.keys(messages).includes(value);

const ask = async (body?: Record<string, unknown>): Promise<unknown> => {
  let response: Response;
  let reply: unknown;
  try {
    response = await fetch('/api/billing', {
      method: body ? 'POST' : 'GET',
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(await sessionHeader()),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    reply = await response.json();
  } catch {
    throw new BillingError('offline');
  }
  if (response.ok) return reply;
  const code = isRecord(reply) ? reply.code : null;
  throw new BillingError(isProblem(code) ? code : 'other');
};

const askOverview = async (
  body?: Record<string, unknown>,
): Promise<BillingOverview> => {
  const reply = await ask(body);
  if (
    !isRecord(reply) ||
    !Array.isArray(reply.prices) ||
    !Array.isArray(reply.subscriptions) ||
    !Array.isArray(reply.payments)
  ) {
    throw new BillingError('other');
  }
  return reply as unknown as BillingOverview;
};

export const loadBilling = (): Promise<BillingOverview> => askOverview();

/** The address of the payment page. Pro starts when the payment is confirmed. */
export const startSubscription = async (plan: BillingPlan): Promise<string> => {
  const reply = await ask({ action: 'start', plan });
  if (
    !isRecord(reply) ||
    typeof reply.url !== 'string' ||
    !/^https?:\/\//.test(reply.url)
  ) {
    throw new BillingError('other');
  }
  return reply.url;
};

export const cancelSubscription = (id: string): Promise<BillingOverview> =>
  askOverview({ action: 'cancel', id });

/** Asks the payment provider now, for when its message is late. */
export const checkSubscription = (id: string): Promise<BillingOverview> =>
  askOverview({ action: 'check', id });

export const billingMessage = (error: unknown): string =>
  error instanceof BillingError ? error.message : messages.other;

/** For "Download everything": read straight from the account's own rows. */
export const listBillingRecords = async () => {
  const [subscriptions, payments] = await Promise.all([
    askCloud((cloud) =>
      cloud
        .from('billing_subscriptions')
        .select(
          'plan, amount, currency, status, provider_ref, period_end, created_at, ended_at',
        )
        .order('created_at'),
    ),
    askCloud((cloud) =>
      cloud
        .from('billing_payments')
        .select(
          'provider_ref, amount, currency, status, refunded_amount, period_start, period_end, paid_at',
        )
        .order('paid_at'),
    ),
  ]);
  return { subscriptions: subscriptions.data, payments: payments.data };
};
