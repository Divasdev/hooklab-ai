import {
  useInfiniteQuery,
  useQuery,
  type InfiniteData,
} from '@tanstack/react-query';

import { getAccountId, getTeamId } from '../lib/accountScope';
import { cloudKeys, queryClient } from '../lib/queryClient';
import { CloudError, cloudMessage } from '../services/cloud';
import {
  addHistory,
  clearHistory,
  countHistory,
  historyPageSize,
  listHistory,
  loadHistoryEntry,
  removeHistory,
  type HistoryItem,
} from '../services/cloudHooksService';
import type { Preferences } from '../types/account';
import type {
  CompareHooksResponse,
  GenerateHooksRequest,
  HistoryEntry,
  HookResult,
  RoastCritique,
} from '../types/hooks';
import type { OpenedEntry } from '../utils/handoff';
import { createId, createLocalStore } from '../utils/localStore';
import { showToast } from '../utils/toast';
import { useAccountId } from './useAccountData';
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

/** Where a finished run belongs, decided when it starts and not when it ends. */
export interface RunOwner {
  accountId: string | null;
  projectId: string | null;
  teamId: string | null;
}

export const ownRun = (projectId: string | null = null): RunOwner => ({
  accountId: getAccountId(),
  projectId,
  teamId: getTeamId(),
});

const savesHistory = (accountId: string): boolean =>
  queryClient.getQueryData<Preferences>(cloudKeys.preferences(accountId))
    ?.saveHistory !== false;

const saveToAccount = async (
  entry: HistoryEntry,
  accountId: string,
  projectId: string | null,
): Promise<void> => {
  try {
    await addHistory([entry], projectId).catch((error: unknown) => {
      // The project was deleted while the hooks were being written.
      if (
        projectId &&
        error instanceof CloudError &&
        error.problem === 'missing'
      ) {
        return addHistory([entry]);
      }
      throw error;
    });
    await queryClient.invalidateQueries({
      queryKey: cloudKeys.history(accountId),
    });
  } catch (error) {
    // Switched off on another device since this page loaded.
    if (error instanceof CloudError && error.problem === 'refused') return;
    if (getAccountId() !== accountId) return;
    showToast("This run wasn't added to your history.", {
      tone: 'problem',
      action: {
        label: 'Try again',
        run: () => void saveToAccount(entry, accountId, projectId),
      },
    });
  }
};

/** Works after the page has closed too: a finished cut is always kept. */
const saveEntry = (
  request: GenerateHooksRequest,
  results: {
    hooks?: HookResult[];
    roast?: RoastCritique;
    compare?: CompareHooksResponse;
  },
  owner: RunOwner,
): void => {
  // Someone else is using the app by now; this run is not theirs.
  if (getAccountId() !== owner.accountId) return;
  // Who the creator is belongs to the profile, not to every old entry.
  const settings = { ...request };
  delete settings.creator;
  const entry: HistoryEntry = {
    ...settings,
    ...results,
    id: createId(),
    timestamp: Date.now(),
  };
  if (owner.accountId) {
    if (savesHistory(owner.accountId)) {
      // History is this person's own; it doesn't point into a team.
      const projectId = owner.teamId ? null : owner.projectId;
      void saveToAccount(entry, owner.accountId, projectId);
    }
    return;
  }
  historyStore.set((entries) =>
    [entry, ...entries].slice(0, maxHistoryEntries),
  );
};

interface History {
  entries: HistoryItem[];
  /** How many there are, which can be more than are loaded. */
  total: number;
  loading: boolean;
  error: string | null;
  loadMore: (() => void) | null;
  saveEntry: typeof saveEntry;
  openEntry: (id: string) => Promise<OpenedEntry>;
  deleteEntry: (id: string) => void;
  clearEntries: () => void;
}

export function useHistory(): History {
  const userId = useAccountId();
  const inBrowser = useLocalStore(historyStore);
  const key = cloudKeys.history(userId);
  const listKey = [...key, 'list'];
  const list = useInfiniteQuery({
    queryKey: listKey,
    queryFn: ({ pageParam }) => listHistory(pageParam),
    initialPageParam: 0,
    getNextPageParam: (page, pages) =>
      page.length === historyPageSize
        ? pages.length * historyPageSize
        : undefined,
    enabled: Boolean(userId),
  });
  const count = useQuery({
    queryKey: [...key, 'count'],
    queryFn: countHistory,
    enabled: Boolean(userId),
  });

  if (!userId) {
    return {
      entries: inBrowser,
      total: inBrowser.length,
      loading: false,
      error: null,
      loadMore: null,
      saveEntry,
      openEntry: (id) => {
        const entry = historyStore.get().find((item) => item.id === id);
        return entry
          ? Promise.resolve(entry)
          : Promise.reject(new CloudError('missing'));
      },
      deleteEntry: (id) => {
        historyStore.set((entries) =>
          entries.filter((entry) => entry.id !== id),
        );
      },
      clearEntries: () => {
        historyStore.set([]);
      },
    };
  }

  const remove = (
    keep: (item: HistoryItem) => boolean,
    save: () => Promise<void>,
  ): void => {
    queryClient.setQueryData<InfiniteData<HistoryItem[], number>>(
      listKey,
      (data) =>
        data && { ...data, pages: data.pages.map((page) => page.filter(keep)) },
    );
    save()
      .catch((error: unknown) =>
        showToast(cloudMessage(error), { tone: 'problem' }),
      )
      .finally(() => void queryClient.invalidateQueries({ queryKey: key }));
  };

  return {
    entries: list.data?.pages.flat() ?? [],
    total: count.data ?? 0,
    loading: list.isPending,
    error: list.error ? cloudMessage(list.error) : null,
    loadMore:
      list.hasNextPage && !list.isFetchingNextPage
        ? () => void list.fetchNextPage()
        : null,
    saveEntry,
    openEntry: loadHistoryEntry,
    deleteEntry: (id) =>
      remove(
        (item) => item.id !== id,
        () => removeHistory(id),
      ),
    clearEntries: () =>
      remove(
        () => false,
        () => clearHistory(userId),
      ),
  };
}
