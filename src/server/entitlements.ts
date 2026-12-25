import {
  finishedStatuses,
  type BillingMode,
  type ProviderStatus,
  type SubscriptionState,
} from '../types/billing.js';
import type { Plan } from '../types/plans.js';

/**
 * The one place that decides who has Pro. Everything that is limited or paid
 * asks for the plan that comes out of here.
 *
 * The order:
 * 1. A valid Pro key. It needs no account and no database, so it keeps working
 *    exactly as it always did, also when the database is down.
 * 2. A subscription of the signed-in account, to the end of the last period that
 *    was paid and not refunded.
 * 3. The free plan.
 */

/** What the database knows about one subscription. Times are milliseconds. */
export interface Standing {
  mode: BillingMode;
  status: ProviderStatus;
  /** The end of the last period that was paid and not given back. */
  paidUntil: number | null;
  /** The newest payment was given back in full. */
  refunded: boolean;
}

export interface Rules {
  now: number;
  /** How long Pro stays on while a failed renewal is tried again. */
  graceDays: number;
  /** On the real site a test payment gives nothing. */
  production: boolean;
}

const dayMs = 86_400_000;

/** Until when a subscription gives Pro, or null when it gives nothing now. */
export const proUntil = (
  { mode, status, paidUntil, refunded }: Standing,
  { now, graceDays, production }: Rules,
): number | null => {
  if (production && mode !== 'live') return null;
  if (paidUntil === null) return null;
  if (now < paidUntil) return paidUntil;
  // "active" as well: the renewal's message can be a few hours behind.
  const beingRenewed =
    (status === 'active' || status === 'pending') && !refunded;
  const graceEnd = paidUntil + graceDays * dayMs;
  return beingRenewed && now < graceEnd ? graceEnd : null;
};

export const subscriptionState = (
  standing: Standing,
  rules: Rules,
): SubscriptionState => {
  const { status, paidUntil, refunded } = standing;
  const until = proUntil(standing, rules);
  if (finishedStatuses.includes(status)) return until ? 'ending' : 'ended';
  // Messages can arrive in any order: "active" may be heard before "paid".
  if (
    paidUntil === null &&
    !refunded &&
    ['created', 'authenticated', 'active'].includes(status)
  ) {
    return 'unpaid';
  }
  if (until === null) return 'stopped';
  if (status === 'paused') return 'paused';
  return status === 'active' ? 'active' : 'retrying';
};

export interface Entitlement {
  plan: Plan;
  source: 'key' | 'subscription' | 'free';
  /** When it ends if nothing renews it. */
  until: number | null;
}

export const decideEntitlement = (
  {
    keyExpiresAt,
    subscriptions = [],
  }: { keyExpiresAt?: number; subscriptions?: Standing[] },
  rules: Rules,
): Entitlement => {
  if (keyExpiresAt !== undefined && keyExpiresAt >= rules.now) {
    return { plan: 'pro', source: 'key', until: keyExpiresAt };
  }
  const until = Math.max(
    0,
    ...subscriptions.map((standing) => proUntil(standing, rules) ?? 0),
  );
  return until > 0
    ? { plan: 'pro', source: 'subscription', until }
    : { plan: 'free', source: 'free', until: null };
};
