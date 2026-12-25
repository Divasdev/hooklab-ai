import {
  billingPlans,
  type BillingMode,
  type BillingPlan,
  type PlanPrice,
} from '../../types/billing.js';
import type { Rules } from '../entitlements.js';
import type { BillingProvider } from './provider.js';
import { createRazorpay } from './razorpay.js';

type Env = Record<string, string | undefined>;

const setting = (env: Env, name: string): string => env[name]?.trim() ?? '';

/** The real site. A preview deployment and a developer's computer are not. */
export const isProduction = (env: Env): boolean =>
  env.VERCEL_ENV === 'production' ||
  (!env.VERCEL_ENV && (env.VERCEL === '1' || env.NODE_ENV === 'production'));

const planSettings: Record<BillingPlan, { ref: string; amount: string }> = {
  pro_monthly: {
    ref: 'RAZORPAY_PLAN_MONTHLY',
    amount: 'BILLING_MONTHLY_AMOUNT',
  },
  pro_yearly: { ref: 'RAZORPAY_PLAN_YEARLY', amount: 'BILLING_YEARLY_AMOUNT' },
};

/** The switch for real money. Nothing else turns it on. */
export const liveSwitch = 'ALLOW_LIVE_PAYMENTS';

const defaultGraceDays = 3;
export const getGraceDays = (env: Env): number => {
  const value = setting(env, 'BILLING_GRACE_DAYS');
  return /^\d{1,2}$/.test(value) && Number(value) <= 14
    ? Number(value)
    : defaultGraceDays;
};

/** What entitlements.ts goes by, from this server's settings. */
export const getRules = (env: Env, now: number): Rules => ({
  now,
  graceDays: getGraceDays(env),
  production: isProduction(env),
});

export interface PlanOffer extends PlanPrice {
  planRef: string;
}

export interface BillingConfig {
  mode: BillingMode | null;
  /** Prices to show, whether or not checkout is open. */
  prices: PlanPrice[];
  /** What can be bought: a price and the provider's plan are both set. */
  offers: PlanOffer[];
  /** For looking up and cancelling. Null without keys that are allowed here. */
  provider: BillingProvider | null;
  /** Someone can start a subscription. */
  open: boolean;
  webhookSecrets: string[];
  /** Why checkout is closed: names of settings, never their values. */
  problems: string[];
}

export const getBillingConfig = (env: Env = process.env): BillingConfig => {
  const problems: string[] = [];
  const keyId = setting(env, 'RAZORPAY_KEY_ID');
  const keySecret = setting(env, 'RAZORPAY_KEY_SECRET');
  const webhookSecrets = [
    'RAZORPAY_WEBHOOK_SECRET',
    'RAZORPAY_WEBHOOK_SECRET_PREVIOUS',
  ]
    .map((name) => setting(env, name))
    .filter(Boolean);
  for (const name of [
    'VITE_SUPABASE_URL',
    'VITE_SUPABASE_PUBLISHABLE_KEY',
    'SUPABASE_SECRET_KEY',
    'RAZORPAY_KEY_ID',
    'RAZORPAY_KEY_SECRET',
    'RAZORPAY_WEBHOOK_SECRET',
  ]) {
    if (!setting(env, name)) problems.push(`${name} is not set`);
  }

  const mode = keyId.startsWith('rzp_live_')
    ? 'live'
    : keyId.startsWith('rzp_test_')
      ? 'test'
      : null;
  if (keyId && !mode) {
    problems.push('RAZORPAY_KEY_ID must start with rzp_test_ or rzp_live_');
  }
  if (mode === 'live' && setting(env, liveSwitch) !== 'true') {
    problems.push(`live keys are set, but ${liveSwitch} is not "true"`);
  }
  // With test cards anyone could give themselves Pro on the real site.
  if (mode === 'test' && isProduction(env)) {
    problems.push('test keys are not accepted on the production site');
  }
  const isAllowed =
    mode === 'live'
      ? setting(env, liveSwitch) === 'true'
      : mode === 'test' && !isProduction(env);

  const currency = setting(env, 'BILLING_CURRENCY').toUpperCase() || 'INR';
  if (!/^[A-Z]{3}$/.test(currency)) {
    problems.push('BILLING_CURRENCY must be a code like INR');
  }
  const prices: PlanPrice[] = [];
  const offers: PlanOffer[] = [];
  for (const plan of billingPlans) {
    const names = planSettings[plan];
    const planRef = setting(env, names.ref);
    const value = setting(env, names.amount);
    const amount = /^[1-9]\d{0,8}$/.test(value) ? Number(value) : null;
    if (value && amount === null) {
      problems.push(`${names.amount} must be a whole number, e.g. in paise`);
    }
    if (amount !== null) prices.push({ plan, amount, currency });
    if (amount !== null && planRef) {
      offers.push({ plan, amount, currency, planRef });
    } else if (amount !== null || planRef) {
      problems.push(`${planRef ? names.amount : names.ref} is not set`);
    }
  }
  if (offers.length === 0) {
    problems.push('no plan has both a price and a Razorpay plan id');
  }

  return {
    mode,
    prices,
    offers,
    webhookSecrets,
    problems,
    provider:
      isAllowed && keySecret ? createRazorpay({ keyId, keySecret }) : null,
    open: problems.length === 0,
  };
};
