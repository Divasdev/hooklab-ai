export type Plan = 'free' | 'pro';

export const meteredActions = [
  'generate',
  'rewrite',
  'expand',
  'ideas',
  'ask',
  'voice',
  'plan',
] as const;
export type MeteredAction = (typeof meteredActions)[number];

/**
 * Daily allowance per visitor. One "generate" is one run of Generate, Roast or
 * Compare. The home page and the app read these numbers too, so the copy can
 * never promise more than the server allows. A limit of 0 means Pro only.
 */
export const planLimits: Record<Plan, Record<MeteredAction, number>> = {
  free: {
    generate: 3,
    rewrite: 5,
    expand: 2,
    ideas: 3,
    ask: 15,
    voice: 0,
    plan: 0,
  },
  pro: {
    generate: 100,
    rewrite: 200,
    expand: 100,
    ideas: 40,
    ask: 200,
    voice: 10,
    plan: 10,
  },
};

export const isProOnly = (action: MeteredAction): boolean =>
  planLimits.free[action] === 0;

export interface ActionUsage {
  used: number;
  limit: number;
}

/** Sent with every metered response so the app can show what is left. */
export interface UsageSnapshot extends ActionUsage {
  action: MeteredAction;
  plan: Plan;
  /** Epoch milliseconds when the daily allowance resets (midnight UTC). */
  resetAt: number;
}

export interface AccountStatus {
  plan: Plan;
  usage: Record<MeteredAction, ActionUsage>;
  resetAt: number;
  /** True when the server can store waitlist emails. */
  waitlistOpen: boolean;
  /** What gives Pro: a key in this browser, or the account's subscription. */
  proSource?: 'key' | 'subscription';
  /** A subscription can be started on this site. */
  billingOpen?: boolean;
  /** The account's plan couldn't be checked; "free" may be wrong. */
  planUnsure?: boolean;
  /** Present when a valid Pro key was sent. */
  licenseExpiresAt?: number;
  /** Present when a key was sent but rejected. */
  licenseError?: string;
}

/**
 * Why a request was turned away:
 * - `daily_limit`: this visitor used today's allowance.
 * - `shared_network`: many free visitors on one connection used theirs.
 * - `slow_down`: too many requests in one minute.
 * - `busy`: the whole service reached its daily or upstream AI limit.
 * - `pro_only`: the feature needs a Pro key.
 */
export type LimitCode =
  'daily_limit' | 'shared_network' | 'slow_down' | 'busy' | 'pro_only';
