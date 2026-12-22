import { historyStore } from '../hooks/useHistory';
import { CloudError } from '../services/cloud';
import { addHistory, addSavedHooks } from '../services/cloudHooksService';
import type { HistoryEntry } from '../types/hooks';
import type { CreatorProfile } from '../types/creator';
import { createLocalStore } from './localStore';
import { parseSavedHooks, savedHooksKey, type SavedHook } from './savedHooks';
import { parseProfile, profileStore } from './workspace';

/**
 * Copies what a guest made in this browser into the account that asks for it.
 * The guest's copy is never changed. Copying twice is harmless: the database
 * keeps one of each.
 */

/** Ids already copied, whoever did it. Belongs to the browser, not an account. */
const copiedKey = 'hooklab_guest_copied';

const readCopied = (): Set<string> => {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(copiedKey) ?? '[]');
    return new Set(Array.isArray(ids) ? (ids as string[]) : []);
  } catch {
    return new Set();
  }
};
const rememberCopied = (ids: string[]): void => {
  try {
    localStorage.setItem(
      copiedKey,
      JSON.stringify([...new Set([...readCopied(), ...ids])].slice(-1000)),
    );
  } catch {
    /* It would only be offered again, and copying again is harmless. */
  }
};

export interface GuestWork {
  hooks: SavedHook[];
  history: HistoryEntry[];
}

/**
 * The guest's saved hooks and history that nobody has copied yet. Work one
 * account already took is not offered to the next person on this computer.
 */
export const findGuestWork = (): GuestWork => {
  const copied = readCopied();
  const read = <T extends { id: string }>(
    key: string,
    parse: (raw: string | null) => T[],
  ): T[] => {
    try {
      return parse(localStorage.getItem(key)).filter(
        ({ id }) => !copied.has(id),
      );
    } catch {
      return [];
    }
  };
  return {
    hooks: read(savedHooksKey, parseSavedHooks),
    history: read(historyStore.key, (raw) =>
      historyStore.parse(raw === null ? null : JSON.parse(raw)),
    ),
  };
};

/** The guest's three setup answers, to start Creator DNA from. */
export const readGuestProfile = (): CreatorProfile | null => {
  try {
    return parseProfile(
      JSON.parse(localStorage.getItem(profileStore.key) ?? 'null'),
    );
  } catch {
    return null;
  }
};

export const countGuestWork = ({ hooks, history }: GuestWork): number =>
  hooks.length + history.length;

export interface ImportProgress {
  done: number;
  total: number;
}

export interface ImportResult {
  added: number;
  /** Already in the account, so left alone. */
  known: number;
  failed: number;
  /** History is switched off, so runs were not copied. */
  skippedHistory: number;
}

const inGroups = <T>(items: T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, index) =>
    items.slice(index * size, (index + 1) * size),
  );

export const importGuestWork = async (
  work: GuestWork,
  options: {
    saveHistory: boolean;
    onProgress: (progress: ImportProgress) => void;
    /** False once someone else signed in: the rest must not go to them. */
    isStillWanted: () => boolean;
  },
): Promise<ImportResult> => {
  const history = options.saveHistory ? work.history : [];
  const result: ImportResult = {
    added: 0,
    known: 0,
    failed: 0,
    skippedHistory: work.history.length - history.length,
  };
  const total = work.hooks.length + history.length;
  let done = 0;
  options.onProgress({ done, total });

  const copy = async <T extends { id: string }>(
    items: T[],
    add: (items: T[]) => Promise<number>,
  ): Promise<void> => {
    try {
      const added = await add(items);
      result.added += added;
      result.known += items.length - added;
      rememberCopied(items.map(({ id }) => id));
    } catch (error) {
      const isLost =
        error instanceof CloudError &&
        (error.problem === 'offline' || error.problem === 'session');
      if (items.length > 1 && !isLost) {
        // One bad item must not cost the others in its group.
        for (const item of items) await copy([item], add);
        return;
      }
      result.failed += items.length;
    }
    done += items.length;
    options.onProgress({ done, total });
  };

  for (const group of inGroups(work.hooks, 50)) {
    if (options.isStillWanted()) await copy(group, addSavedHooks);
  }
  for (const group of inGroups(history, 5)) {
    if (options.isStillWanted()) await copy(group, addHistory);
  }
  return result;
};

/** What this account answered when it was offered the guest's work. */
export const importChoiceStore = createLocalStore(
  'hooklab_import_choice',
  (value): { separate: boolean; laterUntil: number } => {
    const record = (value ?? {}) as Record<string, unknown>;
    return {
      separate: record.separate === true,
      laterUntil: typeof record.laterUntil === 'number' ? record.laterUntil : 0,
    };
  },
);
