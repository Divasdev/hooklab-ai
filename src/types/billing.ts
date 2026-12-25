/** Paid plans, as the server and the plan page both know them. */

export const billingPlans = ['pro_monthly', 'pro_yearly'] as const;
export type BillingPlan = (typeof billingPlans)[number];

export const isBillingPlan = (value: unknown): value is BillingPlan =>
  billingPlans.includes(value as BillingPlan);

/** "test" moves no money; the provider keeps the two apart. */
export type BillingMode = 'test' | 'live';

export const providerStatuses = [
  'created',
  'authenticated',
  'active',
  'pending',
  'halted',
  'paused',
  'cancelled',
  'completed',
  'expired',
] as const;
export type ProviderStatus = (typeof providerStatuses)[number];

/** Nothing comes after these. */
export const finishedStatuses: readonly ProviderStatus[] = [
  'cancelled',
  'completed',
  'expired',
];

export interface PlanPrice {
  plan: BillingPlan;
  /** In the currency's smallest unit, e.g. paise. */
  amount: number;
  currency: string;
}

/** What a subscription means for the person who has it. */
export type SubscriptionState =
  /** A payment page was made; no payment has been confirmed. */
  | 'unpaid'
  /** Paid, and renews by itself. */
  | 'active'
  /** The renewal failed; Pro stays on for a few days while it is tried again. */
  | 'retrying'
  /** On hold at the provider or the bank. Pro stays until the paid time ends. */
  | 'paused'
  /** Still running at the provider, but nothing paid is left. */
  | 'stopped'
  /** Won't renew. Pro stays until the paid time is over. */
  | 'ending'
  /** Over. */
  | 'ended';

export interface SubscriptionView {
  id: string;
  plan: BillingPlan;
  mode: BillingMode;
  amount: number;
  currency: string;
  state: SubscriptionState;
  /** Until when this subscription gives Pro, or null when it doesn't. */
  proUntil: number | null;
  /** When the next payment is due, while it renews. */
  renewsAt: number | null;
  /** The last payment was given back in full, which ended Pro. */
  refunded: boolean;
  /** The provider's page for paying; only while it is unpaid. */
  checkoutUrl: string | null;
  createdAt: number;
}

export interface PaymentView {
  id: string;
  /** The provider's number for it, to quote when asking for help. */
  ref: string;
  plan: BillingPlan;
  mode: BillingMode;
  amount: number;
  currency: string;
  status: 'paid' | 'failed' | 'mismatch';
  /** How much of it was given back. */
  refunded: number;
  periodStart: number | null;
  periodEnd: number | null;
  at: number;
}

export interface BillingOverview {
  /** Someone can start a subscription here and now. */
  open: boolean;
  mode: BillingMode | null;
  /** Only plans whose price is set. Empty: no price is set. */
  prices: PlanPrice[];
  /** Newest first: what runs now, or the last one that did. */
  subscriptions: SubscriptionView[];
  payments: PaymentView[];
}

/** Why the server said no, so the page can say what to do. */
export type BillingProblem =
  | 'session'
  | 'closed'
  | 'already_subscribed'
  | 'too_many_checkouts'
  | 'checked_just_now'
  | 'not_found'
  | 'not_possible'
  | 'provider'
  | 'unavailable';
