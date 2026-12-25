import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

import {
  finishedStatuses,
  providerStatuses,
  type ProviderStatus,
} from '../../types/billing.js';
import { isRecord } from '../creatorContext.js';
import {
  ProviderError,
  type BillingProvider,
  type ProviderPayment,
  type ProviderSubscription,
  type WebhookReader,
} from './provider.js';

/**
 * Razorpay Subscriptions, written from the documentation as read on 2026-12-25:
 * https://razorpay.com/docs/api/payments/subscriptions
 * https://razorpay.com/docs/payments/subscriptions/states
 * https://razorpay.com/docs/webhooks/subscriptions
 * https://razorpay.com/docs/webhooks/validate-test
 *
 * People pay on the page Razorpay hosts (the subscription's short_url), so no
 * script of theirs runs on this site and no card detail ever passes through it.
 */
const api = 'https://api.razorpay.com/v1';
const timeoutMs = 8000;
const name = 'razorpay';

const text = (value: unknown): string | null =>
  typeof value === 'string' && value.length > 0 ? value : null;
const whole = (value: unknown): number | null =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
    ? value
    : null;
/** Razorpay counts seconds. */
const time = (value: unknown): number | null => {
  const seconds = whole(value);
  return seconds ? seconds * 1000 : null;
};
const entityOf = (value: unknown): Record<string, unknown> | null =>
  isRecord(value) && isRecord(value.entity) ? value.entity : null;

const readStatus = (value: unknown): ProviderStatus | null => {
  // The event list also speaks of a "resumed" state.
  const status = value === 'resumed' ? 'active' : value;
  return providerStatuses.includes(status as ProviderStatus)
    ? (status as ProviderStatus)
    : null;
};

const readSubscription = (value: unknown): ProviderSubscription | null => {
  if (!isRecord(value)) return null;
  const subscriptionRef = text(value.id);
  const planRef = text(value.plan_id);
  const status = readStatus(value.status);
  if (!subscriptionRef || !planRef || !status) return null;
  return {
    subscriptionRef,
    planRef,
    status,
    customerRef: text(value.customer_id),
    checkoutRef: isRecord(value.notes)
      ? text(value.notes.hooklab_checkout)
      : null,
    periodStart: time(value.current_start),
    periodEnd: time(value.current_end),
    endedAt: time(value.ended_at),
  };
};

const readPayment = (
  value: unknown,
  period: { start: number | null; end: number | null },
): ProviderPayment | null => {
  if (!isRecord(value)) return null;
  const ref = text(value.id);
  const amount = whole(value.amount);
  const currency = text(value.currency);
  const at = time(value.created_at);
  if (!ref || amount === null || !currency || !at) return null;
  // "refunded" is a captured payment that was given back in full.
  const captured = value.status === 'captured' || value.status === 'refunded';
  if (!captured && value.status !== 'failed') return null;
  return {
    ref,
    amount,
    currency,
    at,
    invoiceRef: text(value.invoice_id),
    state: captured ? 'captured' : 'failed',
    refunded: whole(value.amount_refunded) ?? 0,
    periodStart: period.start,
    periodEnd: period.end,
  };
};

export const createRazorpay = ({
  keyId,
  keySecret,
}: {
  keyId: string;
  keySecret: string;
}): BillingProvider => {
  const authorization = `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`;
  const ask = async (
    method: 'GET' | 'POST',
    path: string,
    body?: unknown,
  ): Promise<Record<string, unknown>> => {
    let status = 0;
    let reply: unknown;
    try {
      const response = await fetch(`${api}${path}`, {
        method,
        headers: {
          Authorization: authorization,
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(timeoutMs),
      });
      status = response.status;
      reply = await response.json();
    } catch {
      throw new ProviderError('unreachable', `no answer (${status})`);
    }
    if (status >= 200 && status < 300 && isRecord(reply)) return reply;
    const code =
      isRecord(reply) && isRecord(reply.error) ? text(reply.error.code) : null;
    throw new ProviderError(
      status >= 400 && status < 500 && status !== 429
        ? 'refused'
        : 'unreachable',
      `${status} ${code ?? ''}`.trim(),
    );
  };
  const refOf = (ref: string): string => encodeURIComponent(ref);
  const fetchSubscription = async (ref: string) => {
    const subscription = readSubscription(
      await ask('GET', `/subscriptions/${refOf(ref)}`),
    );
    if (!subscription) throw new ProviderError('unreachable', 'odd answer');
    return subscription;
  };

  return {
    name,
    mode: keyId.startsWith('rzp_live_') ? 'live' : 'test',

    readPlan: async (planRef) => {
      const { item, period, interval } = await ask(
        'GET',
        `/plans/${refOf(planRef)}`,
      );
      const amount = isRecord(item) ? whole(item.amount) : null;
      const currency = isRecord(item) ? text(item.currency) : null;
      if (amount === null || !currency) {
        throw new ProviderError('unreachable', 'odd answer');
      }
      const months =
        period === 'monthly' ? interval : period === 'yearly' ? 12 : 0;
      return {
        amount,
        currency,
        every:
          months === 1
            ? 'month'
            : months === 12 && (period === 'monthly' || interval === 1)
              ? 'year'
              : null,
      };
    },

    createSubscription: async ({ planRef, checkoutRef, cycles, expiresAt }) => {
      const reply = await ask('POST', '/subscriptions', {
        plan_id: planRef,
        total_count: cycles,
        quantity: 1,
        expire_by: Math.floor(expiresAt / 1000),
        // Razorpay writes to the payer about renewals and failed payments.
        customer_notify: true,
        notes: { hooklab_checkout: checkoutRef },
      });
      const subscriptionRef = text(reply.id);
      const checkoutUrl = text(reply.short_url);
      if (!subscriptionRef || !checkoutUrl || !/^https?:\/\//.test(checkoutUrl))
        throw new ProviderError('unreachable', 'odd answer');
      return { subscriptionRef, checkoutUrl };
    },

    readSubscription: async (ref) => {
      const [subscription, { items }] = await Promise.all([
        fetchSubscription(ref),
        ask('GET', `/invoices?subscription_id=${refOf(ref)}`),
      ]);
      const paid = (Array.isArray(items) ? items : [])
        .filter(isRecord)
        .flatMap((invoice) => {
          const paymentRef = text(invoice.payment_id);
          const end = time(invoice.billing_end);
          return invoice.status === 'paid' && paymentRef && end
            ? [{ paymentRef, end, start: time(invoice.billing_start) }]
            : [];
        })
        .sort((a, b) => b.end - a.end)
        // Older ones are over, so they can't change what someone has now.
        .slice(0, 2);
      const payments = await Promise.all(
        paid.map(async ({ paymentRef, ...period }) =>
          readPayment(
            await ask('GET', `/payments/${refOf(paymentRef)}`),
            period,
          ),
        ),
      );
      return {
        subscription,
        payments: payments.filter((payment) => payment !== null),
      };
    },

    cancelSubscription: async (ref) => {
      try {
        // Not "at the end of the cycle": the reply doesn't say whether that was
        // noted, so nobody could be told for certain that no payment follows.
        const subscription = readSubscription(
          await ask('POST', `/subscriptions/${refOf(ref)}/cancel`, {
            cancel_at_cycle_end: false,
          }),
        );
        if (!subscription) throw new ProviderError('unreachable', 'odd answer');
        return subscription;
      } catch (error) {
        if (!(error instanceof ProviderError) || error.kind !== 'refused') {
          throw error;
        }
        // It can be cancelled only once; a second try finds it over.
        const subscription = await fetchSubscription(ref);
        if (!finishedStatuses.includes(subscription.status)) throw error;
        return subscription;
      }
    },
  };
};

const isSignature = (value: string | null): value is string =>
  value !== null && /^[0-9a-f]{64}$/.test(value);

export const readRazorpayWebhook: WebhookReader = (
  { body, header },
  secrets,
) => {
  const signature = header('x-razorpay-signature');
  const signed =
    isSignature(signature) &&
    secrets.some((secret) =>
      timingSafeEqual(
        createHmac('sha256', secret).update(body).digest(),
        Buffer.from(signature, 'hex'),
      ),
    );
  if (!signed) return { ok: false, reason: 'signature' };

  let message: unknown;
  try {
    message = JSON.parse(Buffer.from(body).toString('utf8'));
  } catch {
    return { ok: false, reason: 'not_json' };
  }
  const payload = isRecord(message) ? message.payload : null;
  const kind = isRecord(message) ? text(message.event) : null;
  if (!isRecord(message) || !isRecord(payload) || !kind) {
    return { ok: false, reason: 'format' };
  }
  // One of the documented samples has the time inside the payload.
  const at = time(message.created_at) ?? time(payload.created_at);
  if (!at) return { ok: false, reason: 'format' };

  const hash = createHash('sha256').update(body).digest('hex');
  const base = {
    provider: name,
    // The header isn't covered by the signature. The hash is, and the database
    // refuses the same hash twice, whatever id comes with it.
    id: header('x-razorpay-event-id')?.slice(0, 100) || hash,
    hash,
    kind: kind.slice(0, 80),
    at,
  };

  if (kind.startsWith('refund.')) {
    const refund = entityOf(payload.refund);
    const payment = entityOf(payload.payment);
    const paymentRef = text(refund?.payment_id);
    // The payment carries the total given back, so the order doesn't matter.
    const amount = whole(payment?.amount_refunded) ?? whole(refund?.amount);
    return {
      ok: true,
      event:
        refund?.status === 'processed' && paymentRef && amount
          ? { ...base, refund: { paymentRef, amount } }
          : base,
    };
  }
  if (!kind.startsWith('subscription.')) return { ok: true, event: base };

  const subscription = readSubscription(entityOf(payload.subscription));
  if (!subscription) return { ok: false, reason: 'format' };
  const { periodStart: start, periodEnd: end } = subscription;
  const payment = readPayment(entityOf(payload.payment), { start, end });
  // Only "charged" says that money arrived for a period. Other messages may
  // repeat an older payment, so from those only a failed one is noted.
  const counts =
    payment && (kind === 'subscription.charged' || payment.state === 'failed');
  return {
    ok: true,
    event: { ...base, ...subscription, ...(counts ? { payment } : {}) },
  };
};
