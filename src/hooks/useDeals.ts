import { useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';

import { cloudKeys } from '../lib/queryClient';
import { cloudMessage } from '../services/cloud';
import {
  dealsOf,
  loadMediaKit,
  saveMediaKit,
  type DealStorage,
} from '../services/dealService';
import type { MediaKit } from '../types/mediaKit';
import type { Stored, Unsaved } from '../utils/documentSession';
import { createLocalStore } from '../utils/localStore';
import { parseMediaKit } from '../utils/mediaKit';
import { isRecord } from '../utils/scripts';
import { showToast } from '../utils/toast';
import { isOpenWorkspace, useDealWorkspace } from './useDealWorkspace';
import { useDocumentSession } from './useDocumentSession';
import { useListChange } from './useListChange';

/** One kind of record, with changes that show at once. */
export interface DealList<T extends { id: string }> {
  items: T[];
  /** Undefined until the first list has arrived. */
  data: T[] | undefined;
  error: Error | null;
  refetch: () => unknown;
  /** These say what went wrong themselves. False means nothing was changed. */
  add: (item: T) => Promise<boolean>;
  change: (id: string, change: Partial<T>) => Promise<boolean>;
  remove: (item: T) => Promise<boolean>;
  /** The same as `change` for a form that shows the problem itself. */
  save: (id: string, change: Partial<T>) => Promise<void>;
  /** A longer text, put together with what others wrote since `seen`. */
  write: (id: string, text: Partial<T>, seen: Partial<T>) => Promise<T>;
}

const useDealList = <T extends { id: string }>(
  keyFor: (workspace: string) => QueryKey,
  storage: DealStorage<T>,
): DealList<T> => {
  const { id: workspace } = useDealWorkspace();
  const client = useQueryClient();
  const changeList = useListChange<T>(keyFor);
  const { data, error, refetch } = useQuery({
    queryKey: keyFor(workspace),
    queryFn: storage.list,
    enabled: Boolean(workspace),
  });

  const save = useCallback(
    async (id: string, change: Partial<T>): Promise<void> => {
      const before = client
        .getQueryData<T[]>(keyFor(workspace))
        ?.find((item) => item.id === id);
      const undo = before
        ? (Object.fromEntries(
            Object.keys(change).map((name) => [name, before[name as keyof T]]),
          ) as Partial<T>)
        : {};
      const apply = (fields: Partial<T>) => (items: T[]) =>
        items.map((item) => (item.id === id ? { ...item, ...fields } : item));
      await changeList(apply(change), apply(undo), () =>
        storage.change(id, change),
      );
    },
    [client, keyFor, workspace, changeList, storage],
  );

  const write = useCallback(
    async (id: string, text: Partial<T>, seen: Partial<T>): Promise<T> => {
      const saved = await storage.write(id, text, seen);
      const has = (items: T[]): T[] =>
        items.map((item) => (item.id === id ? saved : item));
      // It is stored already; this only shows it everywhere.
      await changeList(has, has, () => Promise.resolve());
      return saved;
    },
    [changeList, storage],
  );

  const run = useCallback(
    async (work: () => Promise<void>): Promise<boolean> => {
      try {
        await work();
        return true;
      } catch (problem) {
        // The person may have signed out meanwhile; nothing to say then.
        if (isOpenWorkspace(workspace)) {
          showToast(cloudMessage(problem), {
            tone: 'problem',
            action: { label: 'Try again', run: () => void run(work) },
          });
        }
        return false;
      }
    },
    [workspace],
  );

  return useMemo(() => {
    const without = (id: string) => (items: T[]) =>
      items.filter((item) => item.id !== id);
    const withItem = (item: T) => (items: T[]) => [
      ...without(item.id)(items),
      item,
    ];
    return {
      items: data ?? [],
      data,
      error,
      refetch,
      save,
      write,
      change: (id, change) => run(() => save(id, change)),
      add: (item) =>
        run(() =>
          changeList(withItem(item), without(item.id), () => storage.add(item)),
        ),
      remove: (item) =>
        run(() =>
          changeList(without(item.id), withItem(item), () =>
            storage.remove(item.id),
          ),
        ),
    };
  }, [data, error, refetch, save, write, run, changeList, storage]);
};

const useStorage = () => dealsOf(useDealWorkspace().team);

export const useDealRows = () =>
  useDealList(cloudKeys.deals, useStorage().deals);
export const useDeliverables = () =>
  useDealList(cloudKeys.deliverables, useStorage().deliverables);

/** Everything about the brand deals of the open workspace. */
export const useDeals = () => {
  const workspace = useDealWorkspace();
  const storage = useStorage();
  const client = useQueryClient();
  const deals = useDealRows();
  const contacts = useDealList(cloudKeys.dealContacts, storage.contacts);
  const deliverables = useDeliverables();
  const fees = useDealList(cloudKeys.dealFees, storage.fees);
  const payments = useDealList(cloudKeys.payments, storage.payments);
  const lists = [deals, contacts, deliverables, fees, payments];
  const failed = lists.find(({ data, error }) => error && !data);

  return {
    /** Whose they are, and what may be done with them. */
    workspace,
    deals,
    contacts,
    deliverables,
    fees,
    payments,
    loading: !failed && lists.some(({ data }) => !data),
    error: failed ? cloudMessage(failed.error) : null,
    retry: () => {
      for (const { data, refetch } of lists) if (!data) void refetch();
    },
    /** What belongs to a deal, or points at a contact, changes with it. */
    refreshAll: () => {
      for (const key of [
        cloudKeys.deals,
        cloudKeys.deliverables,
        cloudKeys.dealFees,
        cloudKeys.payments,
      ]) {
        void client.invalidateQueries({ queryKey: key(workspace.id) });
      }
    },
  };
};
export type Deals = ReturnType<typeof useDeals>;

// --- Media kit ---------------------------------------------------------------------

/** Changes to the kit that haven't reached the account yet. */
export const unsavedKitStore = createLocalStore(
  'hooklab_unsaved_media_kit',
  (value): Unsaved<MediaKit>[] =>
    (Array.isArray(value) ? value : []).flatMap((item) =>
      isRecord(item) && typeof item.id === 'string'
        ? [
            {
              id: item.id,
              content: parseMediaKit(item.content),
              base: parseMediaKit(item.base),
            },
          ]
        : [],
    ),
);

const useKitOwner = () => {
  const { id, team, creatorId } = useDealWorkspace();
  return {
    owner: { team, creatorId },
    key: cloudKeys.mediaKit(id, creatorId ?? ''),
    // In a team it takes a moment to know which creator is meant.
    isKnown: Boolean(id && (!team || creatorId)),
  };
};

export const useMediaKit = () => {
  const { owner, key, isKnown } = useKitOwner();
  return useQuery({
    queryKey: key,
    queryFn: () => loadMediaKit(owner),
    enabled: isKnown,
  });
};

/** One session per kit: draw the caller anew when the creator changes. */
export const useMediaKitSession = (stored: Stored<MediaKit>) => {
  const { owner, key } = useKitOwner();
  const client = useQueryClient();
  return useDocumentSession(owner.creatorId ?? 'kit', stored, {
    save: (_id, revision, kit) => saveMediaKit(owner, revision, kit),
    unsaved: unsavedKitStore,
    onSaved: (saved) => client.setQueryData(key, saved),
  });
};
