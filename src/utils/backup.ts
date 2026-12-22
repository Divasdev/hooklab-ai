import { historyStore } from '../hooks/useHistory';
import { isOwnKey, scopedKey } from '../lib/accountScope';
import type { LocalStore } from './localStore';
import { parseSavedHooks, savedHooksKey } from './savedHooks';
import {
  chatStore,
  dismissedStore,
  ideasStore,
  profileStore,
  resultsStore,
  savedIdeasStore,
  voiceSamplesStore,
  voiceStore,
  weekStore,
} from './workspace';

const backupApp = 'hooklab';

const stores: LocalStore<unknown>[] = [
  profileStore,
  voiceStore,
  voiceSamplesStore,
  ideasStore,
  savedIdeasStore,
  dismissedStore,
  chatStore,
  weekStore,
  resultsStore,
  historyStore,
] as LocalStore<unknown>[];

const isUsable = (key: string, value: unknown): boolean => {
  if (key === savedHooksKey) {
    try {
      return parseSavedHooks(JSON.stringify(value)).length > 0;
    } catch {
      return false;
    }
  }
  return stores.some((store) => store.key === key && store.accepts(value));
};

/** Everything except the Pro key, which is a password and stays out of files. */
export const buildBackup = (now: Date = new Date()): string => {
  const data: Record<string, unknown> = {};
  for (const key of [savedHooksKey, ...stores.map((store) => store.key)]) {
    try {
      const raw = localStorage.getItem(scopedKey(key));
      const value: unknown = raw === null ? null : JSON.parse(raw);
      if (isUsable(key, value)) data[key] = value;
    } catch {
      /* One unreadable entry must not cost the creator the rest. */
    }
  }
  return JSON.stringify(
    { app: backupApp, version: 1, savedAt: now.toISOString(), data },
    null,
    2,
  );
};

/** The usable parts of a backup file, or null when it isn't one. */
export const readBackup = (file: string): Map<string, unknown> | null => {
  try {
    const value = JSON.parse(file) as {
      app?: unknown;
      data?: Record<string, unknown>;
    } | null;
    if (value?.app !== backupApp || typeof value.data !== 'object') return null;
    const usable = new Map(
      Object.entries(value.data).filter(([key, item]) => isUsable(key, item)),
    );
    return usable.size > 0 ? usable : null;
  } catch {
    return null;
  }
};

/** Replaces what the backup contains and leaves the rest. Reload afterwards. */
export const restoreBackup = (backup: Map<string, unknown>): boolean => {
  try {
    for (const [key, value] of backup) {
      localStorage.setItem(scopedKey(key), JSON.stringify(value));
    }
    return true;
  } catch {
    return false;
  }
};

/** Only the current owner's data: a guest can't wipe an account's, or back. */
export const deleteLocalData = (): void => {
  try {
    for (const key of Object.keys(localStorage)) {
      if (isOwnKey(key)) localStorage.removeItem(key);
    }
  } catch {
    /* Storage is blocked, so there is nothing stored to delete. */
  }
};
