import { createHash } from 'node:crypto';

import {
  meteredActions,
  planLimits,
  type ActionUsage,
  type LimitCode,
  type MeteredAction,
  type Plan,
  type UsageSnapshot,
} from '../types/plans.js';
import {
  isLicenseSecretUsable,
  licenseErrorMessages,
  verifyLicenseKey,
  type LicenseCheck,
} from './license.js';

type Env = Record<string, string | undefined>;

interface Claim {
  burst: string;
  daily: string;
  global: string;
  /** Counts everyone on one connection; only set for free visitors. */
  shared?: string;
  /** The browser of someone who is signed in; always the last key. */
  browser?: string;
  burstLimit: number;
  limit: number;
  budget: number;
  sharedLimit?: number;
  /** 0 counts the use without holding it against anyone. */
  browserLimit?: number;
}

/** Check and reserve in a single operation, including under concurrent load. */
export interface CounterStore {
  claim(input: Claim): Promise<number | LimitCode>;
  claimRetry(global: string, budget: number): Promise<boolean>;
  refund(keys: string[]): Promise<void>;
  get(keys: string[]): Promise<number[]>;
}

const burstTtl = 90;
const twoDaysSeconds = 172_800;

interface MemoryEntry {
  count: number;
  expiresAt: number;
}

export const createMemoryStore = (
  clock: () => number = Date.now,
): CounterStore => {
  const entries = new Map<string, MemoryEntry>();
  const live = (key: string): MemoryEntry | undefined => {
    const entry = entries.get(key);
    if (entry && entry.expiresAt <= clock()) {
      entries.delete(key);
      return undefined;
    }
    return entry;
  };

  const incr = (key: string, ttlSeconds: number): number => {
    if (entries.size > 5000) {
      for (const candidate of entries.keys()) live(candidate);
    }
    const entry = live(key);
    if (entry) return ++entry.count;
    entries.set(key, { count: 1, expiresAt: clock() + ttlSeconds * 1000 });
    return 1;
  };

  return {
    claim: ({
      burst,
      daily,
      global,
      shared,
      burstLimit,
      limit,
      budget,
      sharedLimit = 0,
      browser,
      browserLimit = 0,
    }) => {
      if (incr(burst, burstTtl) > burstLimit)
        return Promise.resolve('slow_down');
      if ((live(daily)?.count ?? 0) >= limit)
        return Promise.resolve('daily_limit');
      if (
        browser &&
        browserLimit > 0 &&
        (live(browser)?.count ?? 0) >= browserLimit
      )
        return Promise.resolve('daily_limit');
      if (shared && (live(shared)?.count ?? 0) >= sharedLimit)
        return Promise.resolve('shared_network');
      if (budget > 0) {
        if ((live(global)?.count ?? 0) >= budget)
          return Promise.resolve('busy');
        incr(global, twoDaysSeconds);
      }
      if (shared) incr(shared, twoDaysSeconds);
      const used = incr(daily, twoDaysSeconds);
      const usedHere = browser ? incr(browser, twoDaysSeconds) : 0;
      return Promise.resolve(
        browserLimit > 0 ? Math.max(used, usedHere) : used,
      );
    },
    claimRetry: (global, budget) => {
      if ((live(global)?.count ?? 0) >= budget) return Promise.resolve(false);
      incr(global, twoDaysSeconds);
      return Promise.resolve(true);
    },
    refund: (keys) => {
      for (const key of keys) {
        const entry = live(key);
        if (entry && entry.count > 0) entry.count -= 1;
      }
      return Promise.resolve();
    },
    get: (keys) => Promise.resolve(keys.map((key) => live(key)?.count ?? 0)),
  };
};

interface UpstashConfig {
  url: string;
  token: string;
}

export const getUpstashConfig = (env: Env): UpstashConfig | null => {
  for (const prefix of ['UPSTASH_REDIS_REST', 'KV_REST_API']) {
    const url = env[`${prefix}_URL`]?.trim();
    const token = env[`${prefix}_TOKEN`]?.trim();
    if (url && token) return { url: url.replace(/\/+$/, ''), token };
  }
  return null;
};

const upstashTimeoutMs = 2000;

/** Runs Redis commands in one round trip; throws when Upstash is unreachable. */
export const upstashPipeline = async (
  config: UpstashConfig,
  commands: Array<Array<string | number>>,
): Promise<unknown[]> => {
  const response = await fetch(`${config.url}/pipeline`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(commands),
    signal: AbortSignal.timeout(upstashTimeoutMs),
  });
  if (!response.ok) throw new Error(`Upstash responded ${response.status}`);

  const results = (await response.json()) as Array<{
    result?: unknown;
    error?: string;
  }>;
  if (!Array.isArray(results) || results.length !== commands.length) {
    throw new Error('Invalid Upstash response');
  }
  return results.map((entry) => {
    if (entry?.error || entry?.result === undefined)
      throw new Error('Upstash command failed');
    return entry.result;
  });
};

// One round trip to the primary. A pipeline of individual increments cannot
// check all the limits atomically, especially when two functions cold start.
const incrementScript = `
local function increment(key, ttl)
  local count = redis.call('INCR', key)
  if count == 1 then redis.call('EXPIRE', key, ttl) end
  return count
end
`;

const claimScript = `${incrementScript}
if increment(KEYS[1], ARGV[4]) > tonumber(ARGV[1]) then return 'slow_down' end
local daily = tonumber(redis.call('GET', KEYS[2]) or '0')
if daily >= tonumber(ARGV[2]) then return 'daily_limit' end
local shared = tonumber(ARGV[6]) > 0 and KEYS[4]
local browser = ARGV[7] and KEYS[#KEYS]
local browserLimit = tonumber(ARGV[7] or '0')
if browserLimit > 0 and tonumber(redis.call('GET', browser) or '0') >= browserLimit then
  return 'daily_limit'
end
if shared and tonumber(redis.call('GET', shared) or '0') >= tonumber(ARGV[6]) then
  return 'shared_network'
end
local budget = tonumber(ARGV[3])
if budget > 0 then
  if tonumber(redis.call('GET', KEYS[3]) or '0') >= budget then return 'busy' end
  increment(KEYS[3], ARGV[5])
end
if shared then increment(shared, ARGV[5]) end
local used = increment(KEYS[2], ARGV[5])
if browser then
  local usedHere = increment(browser, ARGV[5])
  if browserLimit > 0 and usedHere > used then return usedHere end
end
return used
`;

const retryScript = `${incrementScript}
if tonumber(redis.call('GET', KEYS[1]) or '0') >= tonumber(ARGV[1]) then return 0 end
increment(KEYS[1], ARGV[2])
return 1
`;

const refundScript = `
for _, key in ipairs(KEYS) do
  if tonumber(redis.call('GET', key) or '0') > 0 then redis.call('DECR', key) end
end
return 1
`;

const createUpstashStore = (config: UpstashConfig): CounterStore => {
  const run = async (script: string, keys: string[], args: number[] = []) => {
    const [result] = await upstashPipeline(config, [
      ['EVAL', script, keys.length, ...keys, ...args],
    ]);
    return result;
  };

  return {
    claim: async ({
      burst,
      daily,
      global,
      shared,
      burstLimit,
      limit,
      budget,
      sharedLimit = 0,
      browser,
      browserLimit = 0,
    }) => {
      const result = await run(
        claimScript,
        [
          ...[burst, daily, global],
          ...(shared ? [shared] : []),
          ...(browser ? [browser] : []),
        ],
        [
          ...[burstLimit, limit, budget, burstTtl, twoDaysSeconds, sharedLimit],
          ...(browser ? [browserLimit] : []),
        ],
      );
      if (
        result === 'daily_limit' ||
        result === 'shared_network' ||
        result === 'slow_down' ||
        result === 'busy'
      ) {
        return result;
      }
      if (
        typeof result !== 'number' ||
        !Number.isSafeInteger(result) ||
        result < 1 ||
        result > limit
      ) {
        throw new Error('Invalid Redis reservation');
      }
      return result;
    },
    claimRetry: async (global, budget) => {
      const result = await run(retryScript, [global], [budget, twoDaysSeconds]);
      if (result !== 0 && result !== 1)
        throw new Error('Invalid retry reservation');
      return result === 1;
    },
    refund: async (keys) => {
      await run(refundScript, keys);
    },
    get: async (keys) => {
      // Use the same primary as claim(), even on a different Vercel instance.
      const counts = await run("return redis.call('MGET', unpack(KEYS))", keys);
      if (!Array.isArray(counts) || counts.length !== keys.length) {
        throw new Error('Invalid Redis counter response');
      }
      return counts.map((count) => {
        if (count === null) return 0;
        if (
          !/^\d+$/.test(String(count)) ||
          !Number.isSafeInteger(Number(count))
        ) {
          throw new Error('Invalid Redis counter');
        }
        return Number(count);
      });
    },
  };
};

const memoryStore = createMemoryStore();

export const getDefaultStore = (env: Env = process.env): CounterStore => {
  const config = getUpstashConfig(env);
  if (config) return createUpstashStore(config);
  if (
    env.VERCEL_ENV === 'production' ||
    (!env.VERCEL_ENV && (env.VERCEL === '1' || env.NODE_ENV === 'production'))
  ) {
    throw new Error('Production requires shared quota storage');
  }
  return memoryStore;
};

export interface Visitor {
  plan: Plan;
  /** Hashed; raw IP addresses and keys are never written to the store. */
  id: string;
  /** The hashed connection of a free visitor, shared by a home or campus. */
  network?: string;
  license?: Extract<LicenseCheck, { ok: true }>;
  licenseError?: string;
  /** Someone signed in: the hashed browser they use, which is counted as well. */
  browser?: string;
}

const hash = (value: string): string =>
  createHash('sha256').update(value).digest('hex').slice(0, 24);

/**
 * Free visitors are told apart by a random browser cookie, so two people on
 * one Wi-Fi or mobile network don't use up each other's allowance. Without the
 * cookie the connection itself is the visitor.
 */
export const resolveVisitor = (
  input: { ip: string; licenseKey?: string; browserId?: string },
  env: Env = process.env,
  now: number = Date.now(),
): Visitor => {
  const salt = env.LICENSE_SECRET ?? 'hooklab';
  const network = `ip_${hash(`${salt}:${input.ip}`)}`;
  const anonymous: Visitor = {
    plan: 'free',
    id: input.browserId ? `b_${hash(`${salt}:${input.browserId}`)}` : network,
    network,
  };
  if (!input.licenseKey) return anonymous;

  const check = verifyLicenseKey(input.licenseKey, env.LICENSE_SECRET, {
    now,
    revokedIds: (env.REVOKED_LICENSE_IDS ?? '')
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean),
  });

  return check.ok
    ? { plan: 'pro', id: `pro_${check.id}`, license: check }
    : { ...anonymous, licenseError: licenseErrorMessages[check.reason] };
};

/**
 * Someone signed in is counted by account, on every device together. What they
 * use is also counted for the browser, and a free account stops at whichever is
 * reached first. So signing in, signing out or changing accounts never starts a
 * second allowance. A paid plan isn't held back by what others did here.
 */
export const asAccount = (
  guest: Visitor,
  userId: string,
  plan: Plan,
  env: Env = process.env,
): Visitor => ({
  plan,
  id: `u_${hash(`${env.LICENSE_SECRET ?? 'hooklab'}:${userId}`)}`,
  browser: guest.id,
  ...(plan === 'free' ? { network: guest.network } : {}),
  ...(guest.licenseError ? { licenseError: guest.licenseError } : {}),
});

const dayOf = (now: number): string => new Date(now).toISOString().slice(0, 10);

export const nextResetAt = (now: number): number => {
  const date = new Date(now);
  return Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate() + 1,
  );
};

const dailyKey = (
  now: number,
  action: MeteredAction,
  { id }: Pick<Visitor, 'id'>,
) => `hl:d:${dayOf(now)}:${action}:${id}`;
const sharedKey = (now: number, action: MeteredAction, network: string) =>
  `hl:n:${dayOf(now)}:${action}:${network}`;
const burstKey = (now: number, visitor: Visitor) =>
  `hl:m:${Math.floor(now / 60_000)}:${visitor.id}`;
const globalKey = (now: number) => `hl:g:${dayOf(now)}`;

// Requests per minute across all actions; stops scripts, not people.
const burstLimits: Record<Plan, number> = { free: 8, pro: 20 };
const defaultDailyBudget = 1000;
// Clearing the cookie starts a new visitor, so one connection is capped at the
// allowance of this many people.
export const sharedNetworkFactor = 10;
// Free visitors stop here, which keeps the rest of the day's budget for Pro.
const freeBudgetShare = 0.8;

/** 0 switches the service-wide cap off. */
export const getDailyBudget = (env: Env): number => {
  const raw = env.DAILY_REQUEST_BUDGET?.trim();
  if (!raw || !/^\d+$/.test(raw)) return defaultDailyBudget;
  const parsed = Number(raw);
  return Number.isSafeInteger(parsed) ? parsed : defaultDailyBudget;
};

/** The part of the day's budget a plan may use; 0 means no cap. */
export const getPlanBudget = (env: Env, plan: Plan): number => {
  const budget = getDailyBudget(env);
  return plan === 'free' && isLicenseSecretUsable(env.LICENSE_SECRET)
    ? Math.ceil(budget * freeBudgetShare)
    : budget;
};

export const limitMessages: Record<LimitCode, string> = {
  daily_limit: "You've used today's allowance. It resets at midnight UTC.",
  shared_network:
    'Many people on your network used HookLab today. Try mobile data, or come back after midnight UTC.',
  pro_only: 'This is a Pro feature. Add a Pro key to use it.',
  slow_down: 'That was fast. Wait a few seconds and try again.',
  busy: 'HookLab is at its AI usage limit right now. Please try again in a few minutes.',
};

export interface LimitOptions {
  env?: Env;
  now?: number;
  store?: CounterStore;
}

export type Reservation =
  | {
      ok: true;
      usage: UsageSnapshot;
      /** The first model attempt is reserved with the visitor's action. */
      reserveAttempt: () => Promise<boolean>;
      /** Call with the final HTTP status; failed requests are not charged. */
      release: (status: number) => Promise<void>;
    }
  | { ok: false; code: LimitCode; message: string; usage?: UsageSnapshot };

export const reserve = async (
  action: MeteredAction,
  visitor: Visitor,
  options: LimitOptions = {},
): Promise<Reservation> => {
  const env = options.env ?? process.env;
  const now = options.now ?? Date.now();
  const limit = planLimits[visitor.plan][action];
  if (limit === 0) {
    return { ok: false, code: 'pro_only', message: limitMessages.pro_only };
  }
  const store = options.store ?? getDefaultStore(env);
  const snapshot = (used: number): UsageSnapshot => ({
    action,
    plan: visitor.plan,
    used: Math.min(used, limit),
    limit,
    resetAt: nextResetAt(now),
  });

  const daily = dailyKey(now, action, visitor);
  const budget = getPlanBudget(env, visitor.plan);
  const global = globalKey(now);
  const shared = visitor.network
    ? sharedKey(now, action, visitor.network)
    : undefined;
  const browser = visitor.browser
    ? dailyKey(now, action, { id: visitor.browser })
    : undefined;
  const used = await store.claim({
    burst: burstKey(now, visitor),
    daily,
    global,
    burstLimit: burstLimits[visitor.plan],
    limit,
    budget,
    ...(shared ? { shared, sharedLimit: limit * sharedNetworkFactor } : {}),
    ...(browser
      ? { browser, browserLimit: visitor.plan === 'free' ? limit : 0 }
      : {}),
  });
  if (typeof used !== 'number') {
    return {
      ok: false,
      code: used,
      message: limitMessages[used],
      ...(used === 'daily_limit' ? { usage: snapshot(limit) } : {}),
    };
  }

  let settled = false;
  let attempted = false;
  return {
    ok: true,
    usage: snapshot(used),
    reserveAttempt: async () => {
      if (settled) return false;
      if (attempted && budget > 0) {
        return store.claimRetry(globalKey(options.now ?? Date.now()), budget);
      }
      attempted = true;
      return true;
    },
    release: async (status) => {
      if (settled) return;
      settled = true;
      if (status >= 200 && status < 300) return;
      // Invalid input and resting API keys never reached the model. Once sent,
      // even failed attempts consume site budget, including upstream 400s.
      await store.refund([
        daily,
        ...(shared ? [shared] : []),
        ...(browser ? [browser] : []),
        ...(budget > 0 && !attempted ? [global] : []),
      ]);
    },
  };
};

export const readUsage = async (
  visitor: Visitor,
  options: LimitOptions = {},
): Promise<{ usage: Record<MeteredAction, ActionUsage>; resetAt: number }> => {
  const now = options.now ?? Date.now();
  const store = options.store ?? getDefaultStore(options.env ?? process.env);
  const { browser, plan } = visitor;
  // As in reserve(): a free account has used what this browser has used.
  const ids = [visitor.id, ...(browser && plan === 'free' ? [browser] : [])];
  const counts = await store.get(
    ids.flatMap((id) =>
      meteredActions.map((action) => dailyKey(now, action, { id })),
    ),
  );

  const usage = {} as Record<MeteredAction, ActionUsage>;
  meteredActions.forEach((action, index) => {
    const limit = planLimits[visitor.plan][action];
    const used = Math.max(
      ...ids.map((_, row) => counts[row * meteredActions.length + index] ?? 0),
    );
    usage[action] = { used: Math.min(used, limit), limit };
  });

  return { usage, resetAt: nextResetAt(now) };
};

export const isWaitlistOpen = (env: Env = process.env): boolean =>
  env.PRO_WAITLIST_ENABLED === 'true' && getUpstashConfig(env) !== null;

const emailPattern = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/;

export const normalizeEmail = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && emailPattern.test(email) ? email : null;
};

/** Emails are kept in Redis only; they are never logged. */
export const saveWaitlistEmail = async (
  email: string,
  source: string,
  options: { env?: Env; now?: number } = {},
): Promise<'saved' | 'closed' | 'failed'> => {
  const env = options.env ?? process.env;
  const config = getUpstashConfig(env);
  if (!config || !isWaitlistOpen(env)) return 'closed';

  try {
    const [added] = await upstashPipeline(config, [
      ['SADD', 'hl:waitlist:emails', email],
    ]);
    if (Number(added) === 1) {
      await upstashPipeline(config, [
        [
          'RPUSH',
          'hl:waitlist',
          JSON.stringify({
            email,
            source: source.slice(0, 40),
            at: new Date(options.now ?? Date.now()).toISOString(),
          }),
        ],
      ]);
    }
    return 'saved';
  } catch {
    console.error('[HookLab] Waitlist store unreachable.');
    return 'failed';
  }
};
