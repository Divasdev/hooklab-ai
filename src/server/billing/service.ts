import {
  finishedStatuses,
  type BillingOverview,
  type BillingPlan,
  type SubscriptionView,
} from '../../types/billing.js';
import { proUntil, subscriptionState, type Rules } from '../entitlements.js';
import { getBillingConfig, getRules, type PlanOffer } from './config.js';
import { ProviderError, type BillingProvider } from './provider.js';
import {
  getBillingStore,
  StoreError,
  type BillingStore,
  type StoredSubscription,
} from './store.js';

type Env = Record<string, string | undefined>;

/** How long a payment page stays open. */
const checkoutLastsMs = 24 * 60 * 60_000;
/** Razorpay wants an end. Five years, well inside its limit of ten. */
const cycles: Record<BillingPlan, number> = { pro_monthly: 60, pro_yearly: 5 };

const toView = (row: StoredSubscription, rules: Rules): SubscriptionView => {
  const state = subscriptionState(row, rules);
  const isPayable =
    state === 'unpaid' &&
    row.status === 'created' &&
    (row.checkoutExpiresAt ?? 0) > rules.now;
  return {
    id: row.id,
    plan: row.plan,
    mode: row.mode,
    amount: row.amount,
    currency: row.currency,
    state,
    proUntil: proUntil(row, rules),
    renewsAt: state === 'active' ? row.paidUntil : null,
    refunded: row.refunded,
    checkoutUrl: isPayable ? row.checkoutUrl : null,
    createdAt: row.createdAt,
  };
};

/** What the plan page shows. A guest gets the prices and nothing else. */
export const getOverview = async (
  userId: string | null,
  env: Env = process.env,
  now: number = Date.now(),
): Promise<BillingOverview> => {
  const { mode, prices, open } = getBillingConfig(env);
  const rules = getRules(env, now);
  const store = userId ? getBillingStore(env) : null;
  const { subscriptions, payments } =
    userId && store
      ? await store.overview(userId)
      : { subscriptions: [], payments: [] };
  // On the real site, what was tried with test money is not part of anything.
  const counts = (item: { mode: string }) =>
    !rules.production || item.mode === 'live';

  const views = subscriptions.filter(counts).map((row) => toView(row, rules));
  // Payment pages nobody used say nothing, except the one that is still open.
  const current = views.filter(
    ({ state, checkoutUrl }) =>
      state !== 'ended' && (state !== 'unpaid' || checkoutUrl !== null),
  );
  const confirming = views.filter(
    ({ id, state, checkoutUrl }) =>
      state === 'unpaid' &&
      checkoutUrl === null &&
      subscriptions.some((row) => row.id === id && row.status !== 'created'),
  );
  const last = views.find(
    ({ id, state }) =>
      state === 'ended' &&
      subscriptions.some((row) => row.id === id && row.paidUntil !== null),
  );
  const shown = [...current, ...confirming];
  return {
    open,
    mode,
    prices,
    subscriptions: shown.length > 0 ? shown : last ? [last] : [],
    payments: payments.filter(counts),
  };
};

/** What an operation at the provider needs. */
export interface Desk {
  provider: BillingProvider;
  store: BillingStore;
}

const flatten = ({
  subscription,
  payments,
}: Awaited<ReturnType<BillingProvider['readSubscription']>>) => ({
  ...subscription,
  payments,
});

const priceChecked = new Map<string, number>();
const priceCheckLastsMs = 10 * 60_000;

/** The page must never say another price than the one people will pay. */
const checkPrice = async (
  provider: BillingProvider,
  offer: PlanOffer,
  now: number,
): Promise<void> => {
  const id = [offer.planRef, offer.amount, offer.currency].join(' ');
  if ((priceChecked.get(id) ?? 0) > now) return;
  const real = await provider.readPlan(offer.planRef);
  const every = offer.plan === 'pro_yearly' ? 'year' : 'month';
  if (
    real.amount !== offer.amount ||
    real.currency !== offer.currency ||
    real.every !== every
  ) {
    throw new ProviderError(
      'refused',
      `${offer.plan} is ${offer.amount} ${offer.currency} a ${every} in the settings, but ${real.amount} ${real.currency} a ${real.every ?? 'different period'} at ${provider.name}`,
    );
  }
  priceChecked.set(id, now + priceCheckLastsMs);
};

/** Gives the address of the payment page. It gives nobody Pro. */
export const startSubscription = async (
  userId: string,
  { provider, offer, store }: Desk & { offer: PlanOffer },
  now: number = Date.now(),
): Promise<string> => {
  await checkPrice(provider, offer, now);
  const { id, checkoutUrl, replaces } = await store.start(userId, {
    provider: provider.name,
    mode: provider.mode,
    ...offer,
  });
  // Two open payment pages could both be paid, so the other one is closed. It
  // may have been paid a second ago; then that is the subscription they have.
  for (const other of replaces) {
    const found = await provider.readSubscription(other.ref);
    if (found.subscription.status !== 'created') {
      await store.sync(userId, other.id, { ...flatten(found), at: now });
      if (!finishedStatuses.includes(found.subscription.status)) {
        throw new StoreError('already_subscribed');
      }
      continue;
    }
    const closed = await provider.cancelSubscription(other.ref);
    await store.sync(userId, other.id, { ...closed, at: now });
  }
  if (checkoutUrl) return checkoutUrl;

  const expiresAt = now + checkoutLastsMs;
  const made = await provider.createSubscription({
    planRef: offer.planRef,
    checkoutRef: id,
    cycles: cycles[offer.plan],
    expiresAt,
  });
  await store.attach(userId, id, { ...made, expiresAt });
  return made.checkoutUrl;
};

/** Asks the provider how things stand, for when a message is late or lost. */
export const checkSubscription = async (
  userId: string,
  id: string,
  { provider, store }: Desk,
  now: number = Date.now(),
): Promise<void> => {
  const { ref, mode } = await store.find(userId, id, true);
  if (mode !== provider.mode) throw new ProviderError('refused', 'other mode');
  const found = await provider.readSubscription(ref);
  await store.sync(userId, id, { ...flatten(found), at: now });
};

/** No further payment is taken. Pro stays until the paid time is over. */
export const cancelSubscription = async (
  userId: string,
  id: string,
  { provider, store }: Desk,
  now: number = Date.now(),
): Promise<void> => {
  const { ref, mode, status } = await store.find(userId, id, false);
  if (finishedStatuses.includes(status)) return;
  if (mode !== provider.mode) throw new ProviderError('refused', 'other mode');
  const said = await provider.cancelSubscription(ref);
  await store.sync(userId, id, { ...said, at: now });
};
