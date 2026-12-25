import type {
  BillingMode,
  BillingPlan,
  PaymentView,
} from '../../types/billing.js';
import type { Standing } from '../entitlements.js';
import type {
  BillingEvent,
  ProviderPayment,
  ProviderSubscription,
} from './provider.js';

/**
 * The server's only way to the billing tables: the functions at the end of the
 * billing migration. SUPABASE_SECRET_KEY is read here and nowhere else.
 */
type Env = Record<string, string | undefined>;

export interface StoredStanding extends Standing {
  id: string;
  plan: BillingPlan;
}

export interface StoredSubscription extends StoredStanding {
  amount: number;
  currency: string;
  periodEnd: number | null;
  checkoutUrl: string | null;
  checkoutExpiresAt: number | null;
  createdAt: number;
}

export type StoreProblem =
  | 'already_subscribed'
  | 'too_many_checkouts'
  | 'subscription_not_found'
  | 'checked_just_now'
  | 'unavailable';

export class StoreError extends Error {
  constructor(readonly problem: StoreProblem) {
    super(`Billing records: ${problem}`);
    this.name = 'StoreError';
  }
}

export interface BillingStore {
  access: (userId: string) => Promise<StoredStanding[]>;
  overview: (userId: string) => Promise<{
    subscriptions: StoredSubscription[];
    payments: PaymentView[];
  }>;
  start: (
    userId: string,
    order: {
      provider: string;
      mode: BillingMode;
      plan: BillingPlan;
      planRef: string;
      amount: number;
      currency: string;
    },
  ) => Promise<{
    id: string;
    checkoutUrl: string | null;
    /** Other payment pages that are still open. */
    replaces: Array<{ id: string; ref: string }>;
  }>;
  attach: (
    userId: string,
    id: string,
    made: { subscriptionRef: string; checkoutUrl: string; expiresAt: number },
  ) => Promise<void>;
  find: (
    userId: string,
    id: string,
    check: boolean,
  ) => Promise<StoredStanding & { ref: string }>;
  sync: (
    userId: string,
    id: string,
    said: ProviderSubscription & {
      at: number;
      payments?: ProviderPayment[];
    },
  ) => Promise<void>;
  apply: (event: BillingEvent) => Promise<string>;
}

const problems: readonly StoreProblem[] = [
  'already_subscribed',
  'too_many_checkouts',
  'subscription_not_found',
  'checked_just_now',
];
// A webhook has five seconds for everything.
const timeoutMs = 4000;

/** Null when the server has no key for the database. */
export const getBillingStore = (
  env: Env = process.env,
): BillingStore | null => {
  const url = env.VITE_SUPABASE_URL?.trim().replace(/\/+$/, '');
  const key = env.SUPABASE_SECRET_KEY?.trim();
  if (!url || !key) return null;

  const call = async <T>(
    name: string,
    body: Record<string, unknown>,
  ): Promise<T> => {
    let status = 0;
    let reply: unknown;
    try {
      const response = await fetch(`${url}/rest/v1/rpc/billing_${name}`, {
        method: 'POST',
        headers: {
          apikey: key,
          // The older service_role key is a token and has to be sent as one too.
          ...(key.startsWith('eyJ') ? { Authorization: `Bearer ${key}` } : {}),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
      status = response.status;
      const text = await response.text();
      reply = text ? JSON.parse(text) : null;
    } catch {
      throw new StoreError('unavailable');
    }
    if (status >= 200 && status < 300) return reply as T;
    const { message = '', code = '' } = (reply ?? {}) as {
      message?: string;
      code?: string;
    };
    const problem = problems.find((name) => message.startsWith(name));
    if (problem) throw new StoreError(problem);
    console.error(`[HookLab] Billing records: ${name} ${status} ${code}`);
    throw new StoreError('unavailable');
  };

  return {
    access: (userId) => call('access', { p_user: userId }),
    overview: (userId) => call('overview', { p_user: userId }),
    start: (userId, { provider, mode, plan, planRef, amount, currency }) =>
      call('start', {
        p_user: userId,
        p_provider: provider,
        p_mode: mode,
        p_plan: plan,
        p_provider_plan: planRef,
        p_amount: amount,
        p_currency: currency,
      }),
    attach: (userId, id, { subscriptionRef, checkoutUrl, expiresAt }) =>
      call('attach', {
        p_user: userId,
        p_id: id,
        p_provider_ref: subscriptionRef,
        p_checkout_url: checkoutUrl,
        p_expires_at: new Date(expiresAt).toISOString(),
      }),
    find: (userId, id, check) =>
      call('find', { p_user: userId, p_id: id, p_check: check }),
    sync: (userId, id, said) =>
      call('sync', { p_user: userId, p_id: id, p_said: said }),
    apply: (event) => call('apply', { p_event: event }),
  };
};
