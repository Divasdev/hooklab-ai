import { historyStore } from '../hooks/useHistory';
import { getAccountId, isOwnKey, scopedKey } from '../lib/accountScope';
import { chatStore } from './chat';
import {
  browserResultsStore,
  movedResultsStore,
  settledResultsStore,
} from './browserResults';
import {
  guestCalendarStore,
  guestZoneStore,
  settledWeekStore,
} from './guestCalendar';
import { guestPostsStore } from './guestPosts';
import { guestProductionsStore } from './guestProductions';
import { guestResearchStore } from './guestResearch';
import { guestScriptsStore, guestVersionsStore } from './guestScripts';
import type { LocalStore } from './localStore';
import { parseSavedHooks, savedHooksKey } from './savedHooks';
import {
  dismissedStore,
  ideasStore,
  profileStore,
  resultsStore,
  savedIdeasStore,
  voiceSamplesStore,
  voiceStore,
  weekStore,
} from './workspace';
import { weekDraftStore, wishesStore } from './weekBuilder';

const backupApp = 'hooklab';

const stores: LocalStore<unknown>[] = [
  profileStore,
  voiceStore,
  voiceSamplesStore,
  ideasStore,
  savedIdeasStore,
  dismissedStore,
  guestScriptsStore,
  guestVersionsStore,
  guestProductionsStore,
  guestPostsStore,
  guestResearchStore,
  chatStore,
  weekStore,
  settledWeekStore,
  guestCalendarStore,
  guestZoneStore,
  wishesStore,
  weekDraftStore,
  resultsStore,
  settledResultsStore,
  browserResultsStore,
  movedResultsStore,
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

/** A person's own copy, also while they have a team's workspace open. */
const ownKey = (key: string): string => scopedKey(key, getAccountId());

/** Everything except the Pro key, which is a password and stays out of files. */
export const buildBackup = (now: Date = new Date()): string => {
  const data: Record<string, unknown> = {};
  for (const key of [savedHooksKey, ...stores.map((store) => store.key)]) {
    try {
      const raw = localStorage.getItem(ownKey(key));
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
      localStorage.setItem(ownKey(key), JSON.stringify(value));
    }
    // A week plan from an older file has yet to be put in the calendar.
    if (backup.has(weekStore.key) && !backup.has(settledWeekStore.key)) {
      localStorage.removeItem(ownKey(settledWeekStore.key));
    }
    // The same for posted hooks from before posted videos had numbers.
    if (backup.has(resultsStore.key) && !backup.has(settledResultsStore.key)) {
      localStorage.removeItem(ownKey(settledResultsStore.key));
    }
    // Videos from an older file may not be in the account yet: ask again.
    if (
      backup.has(browserResultsStore.key) &&
      !backup.has(movedResultsStore.key)
    ) {
      localStorage.removeItem(ownKey(movedResultsStore.key));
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
