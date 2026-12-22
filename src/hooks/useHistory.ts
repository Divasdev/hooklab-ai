import type {
  CompareHooksResponse,
  GenerateHooksRequest,
  HistoryEntry,
  HookResult,
  RoastCritique,
} from '../types/hooks';
import { createId, createLocalStore } from '../utils/localStore';
import { useLocalStore } from './useLocalStore';

const maxHistoryEntries = 20;

const isHistoryEntry = (value: unknown): value is HistoryEntry => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }

  const record = value as Record<string, unknown>;

  return (
    typeof record.id === 'string' &&
    typeof record.timestamp === 'number' &&
    typeof record.script === 'string' &&
    typeof record.platform === 'string' &&
    typeof record.tone === 'string' &&
    typeof record.audience === 'string' &&
    typeof record.intensity === 'string' &&
    typeof record.language === 'string' &&
    typeof record.hookWindow === 'number' &&
    (record.mode === 'compare' || Array.isArray(record.hooks))
  );
};

export const historyStore = createLocalStore(
  'hooklab_ai_history',
  (value): HistoryEntry[] =>
    Array.isArray(value)
      ? value
          .filter(isHistoryEntry)
          .map((entry): HistoryEntry =>
            // Entries from the first version have no mode.
            entry.mode ? entry : { ...entry, mode: 'generate' },
          )
          .slice(0, maxHistoryEntries)
      : [],
);

/** Works after the page has closed too: a finished cut is always kept. */
const saveEntry = (
  request: GenerateHooksRequest,
  hooks?: HookResult[],
  roast?: RoastCritique,
  compare?: CompareHooksResponse,
): void => {
  // Who the creator is belongs to the profile, not to every old entry.
  const settings = { ...request };
  delete settings.creator;
  historyStore.set((entries) =>
    [
      {
        ...settings,
        id: createId(),
        timestamp: Date.now(),
        hooks,
        roast,
        compare,
      },
      ...entries,
    ].slice(0, maxHistoryEntries),
  );
};

const deleteEntry = (id: string): void => {
  historyStore.set((entries) => entries.filter((entry) => entry.id !== id));
};

const clearEntries = (): void => {
  historyStore.set([]);
};

export function useHistory() {
  return {
    entries: useLocalStore(historyStore),
    saveEntry,
    deleteEntry,
    clearEntries,
  };
}
