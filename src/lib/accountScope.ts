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

// --- The team workspace ------------------------------------------------------------

// Someone with a team has two or more workspaces under one account. Each has its
// own copy of what this browser keeps, so a draft for the team never shows up in
// their own work, and a reply that arrives after a switch can be dropped.

const teamKey = (account: string): string =>
  `${accountPrefix}${account}_workspace`;

/** This tab's workspace, or the one that was open last. */
const readStoredTeamId = (): string | null => {
  if (!accountId) return null;
  try {
    const stored =
      window.sessionStorage.getItem(teamKey(accountId)) ??
      window.localStorage.getItem(teamKey(accountId));
    return stored && uuid.test(stored) ? stored : null;
  } catch {
    return null;
  }
};

let teamId = readStoredTeamId();
const scopeListeners = new Set<() => void>();
onAccountChange(() => {
  teamId = readStoredTeamId();
  scopeListeners.forEach((listener) => listener());
});

/** The team whose workspace is open, or null for one's own. */
export const getTeamId = (): string | null => teamId;

export const setTeamId = (next: string | null): void => {
  if (next === teamId || !accountId) return;
  teamId = next;
  try {
    // "" is remembered too: this tab chose the person's own workspace.
    window.sessionStorage.setItem(teamKey(accountId), next ?? '');
    window.localStorage.setItem(teamKey(accountId), next ?? '');
  } catch {
    /* The choice then lasts until the page is reloaded. */
  }
  scopeListeners.forEach((listener) => listener());
};

/** Called when the account or the workspace changes. */
export const onScopeChange = (listener: () => void): (() => void) => {
  scopeListeners.add(listener);
  return () => scopeListeners.delete(listener);
};

/** Names whose work is on screen: "", an account, or an account in a team. */
export const getWorkspaceId = (): string =>
  accountId ? (teamId ? `${accountId}/${teamId}` : accountId) : '';

/**
 * "hooklab_chat" for a guest, "hooklab_account_<id>_chat" for an account and
 * "hooklab_account_<id>_team_<id>_chat" in a team. Naming an owner always means
 * their own workspace.
 */
export const scopedKey = (key: string, owner?: string | null): string => {
  const account = owner === undefined ? accountId : owner;
  if (!account) return key;
  const team = owner === undefined && teamId ? `team_${teamId}_` : '';
  return `${accountPrefix}${account}_${team}${key.replace(/^hooklab_/, '')}`;
};

/** Whether a stored key belongs to whoever is using the app now. */
export const isOwnKey = (key: string): boolean =>
  accountId
    ? key.startsWith(`${accountPrefix}${accountId}_`)
    : key.startsWith('hooklab_') && !key.startsWith(accountPrefix);
