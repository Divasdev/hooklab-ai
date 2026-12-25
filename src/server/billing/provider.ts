import type { BillingMode, ProviderStatus } from '../../types/billing.js';

/**
 * What the rest of the app needs from a payment provider. Another provider means
 * another file like razorpay.ts; nothing else knows its names or formats.
 * All times are milliseconds, all amounts the currency's smallest unit.
 */

/** A subscription as the provider describes it at one moment. */
export interface ProviderSubscription {
  subscriptionRef: string;
  planRef: string;
  customerRef: string | null;
  /** The id we gave it when it was made, to find it by if our notes got lost. */
  checkoutRef: string | null;
  status: ProviderStatus;
  periodStart: number | null;
  periodEnd: number | null;
  endedAt: number | null;
}

export interface ProviderPayment {
  ref: string;
  invoiceRef: string | null;
  amount: number;
  currency: string;
  state: 'captured' | 'failed';
  /** How much of it has been given back so far. */
  refunded: number;
  periodStart: number | null;
  periodEnd: number | null;
  at: number;
}

/** One verified message. */
export interface BillingEvent extends Partial<ProviderSubscription> {
  provider: string;
  id: string;
  /** SHA-256 of the message, which is what the signature covers. */
  hash: string;
  kind: string;
  at: number;
  payment?: ProviderPayment;
  refund?: { paymentRef: string; amount: number };
}

export interface BillingProvider {
  readonly name: string;
  readonly mode: BillingMode;
  /** What the plan really costs there. */
  readPlan: (planRef: string) => Promise<{
    amount: number;
    currency: string;
    every: 'month' | 'year' | null;
  }>;
  createSubscription: (input: {
    planRef: string;
    checkoutRef: string;
    /** How many times it renews at most; the provider wants a number. */
    cycles: number;
    expiresAt: number;
  }) => Promise<{ subscriptionRef: string; checkoutUrl: string }>;
  /** The state now, with the payments that were made. */
  readSubscription: (ref: string) => Promise<{
    subscription: ProviderSubscription;
    payments: ProviderPayment[];
  }>;
  /**
   * Stops every further payment and gives the state afterwards. One that is over
   * already counts as done. What was paid for stays: see entitlements.ts.
   */
  cancelSubscription: (ref: string) => Promise<ProviderSubscription>;
}

/**
 * Turns a webhook into an event, or says why not. Nothing in the message is
 * looked at before its signature has been checked.
 */
export type WebhookReader = (
  message: { body: Uint8Array; header: (name: string) => string | null },
  secrets: readonly string[],
) => { ok: true; event: BillingEvent } | { ok: false; reason: string };

export class ProviderError extends Error {
  constructor(
    /** "refused": it answered no. "unreachable": no usable answer. */
    readonly kind: 'refused' | 'unreachable',
    /** Status and code only; a provider's text can name a customer. */
    readonly detail: string,
  ) {
    super(`Payment provider: ${detail}`);
    this.name = 'ProviderError';
  }
}
