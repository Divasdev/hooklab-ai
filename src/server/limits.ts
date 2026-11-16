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
  licenseErrorMessages,
  verifyLicenseKey,
  type LicenseCheck,
} from './license.js';

type Env = Record<string, string | undefined>;

/**
 * Counters live in Upstash Redis when it is configured (durable across
 * serverless instances) and in process memory otherwise. Memory counters reset
 * on a cold start, so production should set the Upstash variables.
 */
export interface CounterStore {
  /** Adds one and returns the new value; the key expires after `ttlSeconds`. */
  incr(key: string, ttlSeconds: number): Promise<number>;
  decr(key: string): Promise<void>;
  get(keys: string[]): Promise<number[]>;
}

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

  // Promise-returning so memory and Redis stores are interchangeable.
  return {
    incr: (key, ttlSeconds) => {
      if (entries.size > 5000) {
        for (const candidate of entries.keys()) live(candidate);
      }
      const entry = live(key);
      if (entry) {
        entry.count += 1;
        return Promise.resolve(entry.count);
      }
      entries.set(key, { count: 1, expiresAt: clock() + ttlSeconds * 1000 });
      return Promise.resolve(1);
    },
    decr: (key) => {
      const entry = live(key);
      if (entry && entry.count > 0) entry.count -= 1;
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
  const url = (env.UPSTASH_REDIS_REST_URL ?? env.KV_REST_API_URL)?.trim();
  const token = (env.UPSTASH_REDIS_REST_TOKEN ?? env.KV_REST_API_TOKEN)?.trim();
  return url && token ? { url: url.replace(/\/+$/, ''), token } : null;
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
  return results.map((entry) => {
    if (entry.error) throw new Error('Upstash command failed');
    return entry.result;
  });
};

const createUpstashStore = (
  config: UpstashConfig,
  fallback: CounterStore,
): CounterStore => {
  // If Redis is down, keep serving with in-memory limits instead of failing.
  const guarded = async <T>(
    run: () => Promise<T>,
    otherwise: () => Promise<T>,
  ): Promise<T> => {
    try {
      return await run();
    } catch {
      console.warn('[HookLab] Limit store unreachable; using memory limits.');
      return otherwise();
    }
  };

  return {
    incr: (key, ttlSeconds) =>
      guarded(
        async () => {
          const [count] = await upstashPipeline(config, [
            ['INCR', key],
            ['EXPIRE', key, ttlSeconds, 'NX'],
          ]);
          return Number(count);
        },
        () => fallback.incr(key, ttlSeconds),
      ),
    decr: (key) =>
      guarded(
        async () => {
          await upstashPipeline(config, [['DECR', key]]);
        },
        () => fallback.decr(key),
      ),
    get: (keys) =>
      guarded(
        async () =>
          (await upstashPipeline(config, [['MGET', ...keys]])).flatMap(
            (values) =>
              (values as Array<string | null>).map((value) =>
                Math.max(0, Number(value ?? 0)),
              ),
          ),
        () => fallback.get(keys),
      ),
  };
};

const memoryStore = createMemoryStore();
let cachedStore: { key: string; store: CounterStore } | null = null;

export const getDefaultStore = (env: Env = process.env): CounterStore => {
  const config = getUpstashConfig(env);
  if (!config) return memoryStore;
  if (cachedStore?.key !== config.url) {
    cachedStore = {
      key: config.url,
      store: createUpstashStore(config, memoryStore),
    };
  }
  return cachedStore.store;
};

export interface Visitor {
  plan: Plan;
  /** Hashed; raw IP addresses and keys are never written to the store. */
  id: string;
  license?: Extract<LicenseCheck, { ok: true }>;
  licenseError?: string;
}

const hash = (value: string): string =>
  createHash('sha256').update(value).digest('hex').slice(0, 24);

export const resolveVisitor = (
  input: { ip: string; licenseKey?: string },
  env: Env = process.env,
  now: number = Date.now(),
): Visitor => {
  const anonymous: Visitor = {
    plan: 'free',
    id: `ip_${hash(`${env.LICENSE_SECRET ?? 'hooklab'}:${input.ip}`)}`,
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

const dayOf = (now: number): string => new Date(now).toISOString().slice(0, 10);

export const nextResetAt = (now: number): number => {
  const date = new Date(now);
  return Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate() + 1,
  );
};

const dailyKey = (now: number, action: MeteredAction, visitor: Visitor) =>
  `hl:d:${dayOf(now)}:${action}:${visitor.id}`;
const burstKey = (now: number, visitor: Visitor) =>
  `hl:m:${Math.floor(now / 60_000)}:${visitor.id}`;
const globalKey = (now: number) => `hl:g:${dayOf(now)}`;

// Requests per minute across all actions; stops scripts, not people.
const burstLimits: Record<Plan, number> = { free: 8, pro: 20 };
const defaultDailyBudget = 1000;
const twoDaysSeconds = 172_800;

/** 0 switches the service-wide cap off. */
export const getDailyBudget = (env: Env): number => {
  const raw = env.DAILY_REQUEST_BUDGET?.trim();
  if (!raw) return defaultDailyBudget;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 0
    ? Math.floor(parsed)
    : defaultDailyBudget;
};

export const limitMessages: Record<LimitCode, string> = {
  daily_limit: "You've used today's allowance. It resets at midnight UTC.",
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
  const store = options.store ?? getDefaultStore(env);
  const limit = planLimits[visitor.plan][action];
  const snapshot = (used: number): UsageSnapshot => ({
    action,
    plan: visitor.plan,
    used: Math.min(used, limit),
    limit,
    resetAt: nextResetAt(now),
  });

  if (
    (await store.incr(burstKey(now, visitor), 90)) > burstLimits[visitor.plan]
  ) {
    return { ok: false, code: 'slow_down', message: limitMessages.slow_down };
  }

  const daily = dailyKey(now, action, visitor);
  const used = await store.incr(daily, twoDaysSeconds);
  if (used > limit) {
    await store.decr(daily);
    return {
      ok: false,
      code: 'daily_limit',
      message: limitMessages.daily_limit,
      usage: snapshot(limit),
    };
  }

  const budget = getDailyBudget(env);
  const global = globalKey(now);
  if (budget > 0 && (await store.incr(global, twoDaysSeconds)) > budget) {
    await Promise.all([store.decr(global), store.decr(daily)]);
    console.warn('[HookLab] Daily request budget reached.');
    return { ok: false, code: 'busy', message: limitMessages.busy };
  }

  return {
    ok: true,
    usage: snapshot(used),
    release: async (status) => {
      if (status >= 200 && status < 300) return;
      // The visitor is never charged for a failed request. The service-wide
      // budget is only refunded when no AI call can have been made.
      await Promise.all([
        store.decr(daily),
        budget > 0 && status === 400 ? store.decr(global) : undefined,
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
  const counts = await store.get(
    meteredActions.map((action) => dailyKey(now, action, visitor)),
  );

  const usage = {} as Record<MeteredAction, ActionUsage>;
  meteredActions.forEach((action, index) => {
    const limit = planLimits[visitor.plan][action];
    usage[action] = { used: Math.min(counts[index] ?? 0, limit), limit };
  });

  return { usage, resetAt: nextResetAt(now) };
};

export const isWaitlistOpen = (env: Env = process.env): boolean =>
  getUpstashConfig(env) !== null;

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
  const config = getUpstashConfig(options.env ?? process.env);
  if (!config) return 'closed';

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
