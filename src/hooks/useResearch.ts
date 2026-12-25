import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo } from 'react';

import { getWorkspaceId } from '../lib/accountScope';
import { cloudKeys } from '../lib/queryClient';
import { cloudMessage } from '../services/cloud';
import {
  confirmReads,
  loadReader,
  researchOf,
  type ResearchStorage,
} from '../services/researchService';
import type { ResearchPlace, ResearchSource } from '../types/research';
import { guestResearch, guestResearchStore } from '../utils/guestResearch';
import { newestFirst } from '../utils/research';
import { showToast } from '../utils/toast';
import { useAccountId, useTeamId, useWorkspaceId } from './useAccountData';
import { useListChange } from './useListChange';

const always = { networkMode: 'always' } as const;

const useStorage = (): ResearchStorage => {
  const teamId = useTeamId();
  return useAccountId() ? researchOf(teamId) : guestResearch;
};

/** Another tab of the same browser may be the one that changed a guest's. */
const useGuestChanges = (): void => {
  const userId = useAccountId();
  const client = useQueryClient();
  useEffect(
    () =>
      userId
        ? undefined
        : guestResearchStore.subscribe(
            () =>
              void client.invalidateQueries({
                queryKey: cloudKeys.research(''),
              }),
          ),
    [userId, client],
  );
};

export interface Research {
  sources: ResearchSource[];
  loading: boolean;
  error: string | null;
  retry: () => void;
  /** These say what went wrong themselves. False means nothing was changed. */
  add: (source: ResearchSource) => Promise<boolean>;
  /** `seen` is the source as it was when the change began. */
  change: (source: ResearchSource, seen: ResearchSource) => Promise<boolean>;
  /** Takes it off the list, with a way back. */
  remove: (source: ResearchSource) => void;
}

const without =
  (id: string) =>
  (sources: ResearchSource[]): ResearchSource[] =>
    sources.filter((source) => source.id !== id);
const withSource =
  (source: ResearchSource) =>
  (sources: ResearchSource[]): ResearchSource[] =>
    newestFirst([...without(source.id)(sources), source]);

/** The notes and sources of one piece of work, from every place they can be. */
export function useResearch(places: ResearchPlace[]): Research {
  const userId = useWorkspaceId();
  const storage = useStorage();
  const client = useQueryClient();
  const name = JSON.stringify(places.map(({ type, id }) => [type, id]));
  const keyFor = useCallback(
    (user: string) => cloudKeys.researchOf(user, name),
    [name],
  );
  const changeList = useListChange<ResearchSource>(keyFor);
  useGuestChanges();

  const { data, error, isPending, refetch } = useQuery({
    queryKey: keyFor(userId),
    queryFn: async () =>
      newestFirst((await Promise.all(places.map(storage.list))).flat()),
    enabled: places.length > 0,
    ...always,
  });

  const run = useCallback(
    async (
      next: (sources: ResearchSource[]) => ResearchSource[],
      back: (sources: ResearchSource[]) => ResearchSource[],
      store: () => Promise<unknown>,
    ): Promise<boolean> => {
      try {
        await changeList(next, back, store);
        // The same notes can be open on another page.
        void client.invalidateQueries({ queryKey: cloudKeys.research(userId) });
        return true;
      } catch (problem) {
        if (getWorkspaceId() === userId) {
          showToast(cloudMessage(problem), { tone: 'problem' });
        }
        return false;
      }
    },
    [changeList, client, userId],
  );

  const add = useCallback(
    (source: ResearchSource) =>
      run(withSource(source), without(source.id), () => storage.add([source])),
    [run, storage],
  );

  const change = useCallback(
    (source: ResearchSource, seen: ResearchSource) => {
      const before = client
        .getQueryData<ResearchSource[]>(keyFor(userId))
        ?.find(({ id }) => id === source.id);
      return run(
        withSource(source),
        before ? withSource(before) : (sources) => sources,
        async () => {
          const stored = await storage.change(source, seen);
          if (stored.text !== source.text && getWorkspaceId() === userId) {
            showToast(
              'This text was changed somewhere else, too. Both versions are kept.',
            );
          }
        },
      );
    },
    [run, storage, client, keyFor, userId],
  );

  const remove = useCallback(
    (source: ResearchSource): void => {
      void run(without(source.id), withSource(source), () =>
        storage.remove(source.id),
      ).then((done) => {
        if (!done) return;
        showToast(
          source.kind === 'note' ? 'Note removed.' : 'Source removed.',
          {
            action: { label: 'Undo', run: () => void add(source) },
          },
        );
      });
    },
    [run, storage, add],
  );

  return useMemo(
    () => ({
      sources: data ?? [],
      loading: places.length > 0 && isPending,
      error: error && !data ? cloudMessage(error) : null,
      retry: () => void refetch(),
      add,
      change,
      remove,
    }),
    [data, places.length, isPending, error, refetch, add, change, remove],
  );
}

/** Topics by name that have notes. */
export const useTopics = (): string[] => {
  const userId = useWorkspaceId();
  const storage = useStorage();
  useGuestChanges();
  return (
    useQuery({
      queryKey: cloudKeys.researchOf(userId, 'topics'),
      queryFn: storage.topics,
      ...always,
    }).data ?? []
  );
};

/** Whether this site can open pages itself. Null until it has answered. */
export const useCanRead = (): boolean | null => {
  const { data, isPending } = useQuery({
    queryKey: ['site', 'reader'],
    queryFn: loadReader,
    staleTime: 10 * 60_000,
    retry: false,
  });
  return isPending ? null : (data?.canRead ?? false);
};

export type ReadState = 'none' | 'checking' | 'confirmed' | 'unconfirmed';

/** Which sources HookLab itself read, as the server says. */
export const useReadStates = (
  sources: ResearchSource[],
): ((source: ResearchSource) => ReadState) => {
  const claimed = sources.filter(({ read }) => read !== null);
  const { data, isPending } = useQuery({
    queryKey: [
      'site',
      'reads',
      claimed.map(({ id, read }) => `${id} ${read?.proof}`).join('\n'),
    ],
    queryFn: () => confirmReads(claimed),
    enabled: claimed.length > 0,
    staleTime: 10 * 60_000,
    retry: 1,
  });
  return (source) =>
    !source.read
      ? 'none'
      : isPending
        ? 'checking'
        : data?.includes(source.id)
          ? 'confirmed'
          : 'unconfirmed';
};
