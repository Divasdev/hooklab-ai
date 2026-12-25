import { onAccountChange } from '../lib/accountScope';
import { sessionHeader } from '../lib/sessionHeader';
import type {
  AccountStatus,
  MeteredAction,
  UsageSnapshot,
} from '../types/plans';

/**
 * The visitor's plan, today's usage and their Pro key, shared by the home page
 * and the app. The Pro key stays in this browser; the server only verifies it.
 */
export interface AccountState {
  status: AccountStatus | null;
  licenseKey: string;
}

export const licenseStorageKey = 'hooklab_license_key';

const readStoredKey = (): string => {
  try {
    return window.localStorage.getItem(licenseStorageKey)?.trim() ?? '';
  } catch {
    return '';
  }
};

let state: AccountState = { status: null, licenseKey: readStoredKey() };
const listeners = new Set<() => void>();

const setState = (next: Partial<AccountState>): void => {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
};

export const subscribeAccount = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const getAccountState = (): AccountState => state;

const serverState: AccountState = { status: null, licenseKey: '' };
/** For pages rendered at build time: no plan, no key, no browser. */
export const getServerAccountState = (): AccountState => serverState;

export const getLicenseKey = (): string => state.licenseKey;

const isAccountStatus = (value: unknown): value is AccountStatus => {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    (record.plan === 'free' || record.plan === 'pro') &&
    typeof record.usage === 'object' &&
    record.usage !== null &&
    typeof record.resetAt === 'number'
  );
};

const requestStatus = async (key: string): Promise<AccountStatus | null> => {
  try {
    const response = await fetch('/api/account', {
      headers: {
        ...(key ? { 'X-HookLab-License': key } : {}),
        ...(await sessionHeader()),
      },
    });
    const payload: unknown = await response.json();
    return response.ok && isAccountStatus(payload) ? payload : null;
  } catch {
    return null;
  }
};

let pending: {
  state: AccountState;
  request: Promise<AccountStatus | null>;
} | null = null;

/** Loads plan and usage. It never calls the AI model. */
export const refreshAccount = (): Promise<AccountStatus | null> => {
  if (pending?.state === state) return pending.request;
  const initial = state;
  const request = requestStatus(initial.licenseKey)
    .then((status) => {
      // A slow account read must never overwrite a newer usage header or key.
      if (state === initial) setState({ status });
      return status;
    })
    .finally(() => {
      if (pending?.state === initial) pending = null;
    });
  pending = { state: initial, request };
  return request;
};

// Another person, or a guest again: their plan and usage are other numbers.
onAccountChange(() => {
  setState({ status: null });
  if (listeners.size > 0) void refreshAccount();
});

/** Updates the meter from the usage a metered response reported. */
export const applyUsage = (snapshot: UsageSnapshot): void => {
  if (snapshot.resetAt <= Date.now()) {
    void refreshAccount();
    return;
  }
  const current =
    state.status?.resetAt === snapshot.resetAt &&
    state.status.plan === snapshot.plan
      ? state.status
      : null;
  if ((current?.usage[snapshot.action]?.used ?? 0) > snapshot.used) {
    // Two simultaneous calls can finish in the opposite order.
    void refreshAccount();
    return;
  }
  const usage = {
    ...(current?.usage ?? {}),
    [snapshot.action]: { used: snapshot.used, limit: snapshot.limit },
  } as AccountStatus['usage'];

  setState({
    status: {
      waitlistOpen: false,
      ...current,
      plan: snapshot.plan,
      resetAt: snapshot.resetAt,
      usage,
    },
  });
  if (!current) void refreshAccount();
};

export const activateLicenseKey = async (
  key: string,
): Promise<{ ok: true } | { ok: false; error: string }> => {
  const trimmed = key.trim();
  if (!trimmed) return { ok: false, error: 'Paste your Pro key first.' };

  const status = await requestStatus(trimmed);
  if (!status) {
    return { ok: false, error: "Couldn't check that key. Try again." };
  }
  if (status.plan !== 'pro') {
    return {
      ok: false,
      error: status.licenseError ?? "That key isn't valid. Check for typos.",
    };
  }

  try {
    window.localStorage.setItem(licenseStorageKey, trimmed);
  } catch {
    /* The key still works until this tab is closed. */
  }
  setState({ status, licenseKey: trimmed });
  return { ok: true };
};

export const removeLicenseKey = (): void => {
  try {
    window.localStorage.removeItem(licenseStorageKey);
  } catch {
    /* Nothing stored, nothing to remove. */
  }
  setState({ licenseKey: '', status: null });
  void refreshAccount();
};

export const remaining = (
  status: AccountStatus | null,
  action: MeteredAction,
  now: number = Date.now(),
): number | null => {
  // After the reset time the numbers are stale; treat them as unknown.
  if (!status || status.resetAt <= now || !status.usage[action]) return null;
  const { used, limit } = status.usage[action];
  return Math.max(0, limit - used);
};

export const formatResetIn = (
  resetAt: number,
  now: number = Date.now(),
): string => {
  const minutes = Math.max(1, Math.ceil((resetAt - now) / 60_000));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 || hours >= 6 ? `${hours}h` : `${hours}h ${rest}m`;
};

export const joinWaitlist = async (
  email: string,
  source: string,
): Promise<{ ok: true } | { ok: false; error: string }> => {
  try {
    const response = await fetch('/api/account', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'waitlist', email, source }),
    });
    if (response.ok) return { ok: true };

    const payload = (await response.json().catch(() => null)) as {
      error?: unknown;
    } | null;
    return {
      ok: false,
      error:
        typeof payload?.error === 'string'
          ? payload.error
          : "Couldn't save that. Try again.",
    };
  } catch {
    return {
      ok: false,
      error: "Couldn't reach HookLab. Check your connection.",
    };
  }
};
