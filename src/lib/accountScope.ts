import { accountsAvailable } from '../config/supabase';

/**
 * Whose data this browser is showing: null for a guest, or the signed-in
 * account's id. Everything kept in local storage or in memory follows it, so a
 * guest and each account have their own copy and never see one another's.
 */

/** Where the sign-in is kept. Not "hooklab_…": those keys can be backed up. */
export const sessionKey = 'hooklab-session';

const accountPrefix = 'hooklab_account_';
const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** Read before anything loads, so the first write already has an owner. */
export const readStoredAccountId = (): string | null => {
  if (!accountsAvailable || typeof window === 'undefined') return null;
  try {
    const session = JSON.parse(
      window.localStorage.getItem(sessionKey) ?? 'null',
    ) as { user?: { id?: unknown } } | null;
    const id = session?.user?.id;
    return typeof id === 'string' && uuid.test(id) ? id : null;
  } catch {
    return null;
  }
};

let accountId = readStoredAccountId();
const listeners = new Set<() => void>();

export const getAccountId = (): string | null => accountId;

export const setAccountId = (next: string | null): void => {
  if (next === accountId) return;
  accountId = next;
  listeners.forEach((listener) => listener());
};

export const onAccountChange = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** "hooklab_chat" for a guest, "hooklab_account_<id>_chat" for an account. */
export const scopedKey = (
  key: string,
  owner: string | null = accountId,
): string =>
  owner ? `${accountPrefix}${owner}_${key.replace(/^hooklab_/, '')}` : key;

/** Whether a stored key belongs to whoever is using the app now. */
export const isOwnKey = (key: string): boolean =>
  accountId
    ? key.startsWith(`${accountPrefix}${accountId}_`)
    : key.startsWith('hooklab_') && !key.startsWith(accountPrefix);
