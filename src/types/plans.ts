export type Plan = 'free' | 'pro';

export const meteredActions = ['generate', 'rewrite', 'expand'] as const;
export type MeteredAction = (typeof meteredActions)[number];

/**
 * Daily allowance per visitor. One "generate" is one run of Generate, Roast or
 * Compare. The home page and the app read these numbers too, so the copy can
 * never promise more than the server allows.
 */
export const planLimits: Record<Plan, Record<MeteredAction, number>> = {
  free: { generate: 10, rewrite: 20, expand: 10 },
  pro: { generate: 100, rewrite: 200, expand: 100 },
};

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
  /** Present when a valid Pro key was sent. */
  licenseExpiresAt?: number;
  /** Present when a key was sent but rejected. */
  licenseError?: string;
}

/**
 * Why a request was turned away:
 * - `daily_limit`: this visitor used today's allowance.
 * - `slow_down`: too many requests in one minute.
 * - `busy`: the whole service reached its daily or upstream AI limit.
 */
export type LimitCode = 'daily_limit' | 'slow_down' | 'busy';
