import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { getWorkspaceId } from '../lib/accountScope';
import { cloudKeys } from '../lib/queryClient';
import { calendarOf } from '../services/calendarService';
import { CloudError, cloudMessage } from '../services/cloud';
import type { EntryChange, PlanEntry } from '../types/calendar';
import {
  guestCalendar,
  guestCalendarStore,
  guestZoneStore,
  moveGuestWeek,
} from '../utils/guestCalendar';
import { deviceZone, todayIn } from '../utils/timeZone';
import { showToast } from '../utils/toast';
import {
  useAccountId,
  usePreferences,
  useSavePreferences,
  useTeamId,
  useWorkspaceId,
} from './useAccountData';
import { useListChange } from './useListChange';
import { useLocalStore } from './useLocalStore';

export interface Calendar {
  entries: PlanEntry[];
  /** True until an account's calendar has arrived. */
  loading: boolean;
  error: string | null;
  retry: () => void;
  /** These say what went wrong themselves. False means nothing was changed. */
  add: (entry: PlanEntry) => Promise<boolean>;
  change: (id: string, change: EntryChange) => Promise<boolean>;
  remove: (entry: PlanEntry) => Promise<boolean>;
  /**
   * Adds and changes several at once, for the week planner. Throws when it
   * breaks off; asking again finishes it and adds nothing twice.
   */
  apply: (
    added: PlanEntry[],
    changed: Array<{ id: string; change: EntryChange }>,
  ) => Promise<void>;
}

const without =
  (id: string) =>
  (entries: PlanEntry[]): PlanEntry[] =>
    entries.filter((entry) => entry.id !== id);
const withEntry =
  (entry: PlanEntry) =>
  (entries: PlanEntry[]): PlanEntry[] => [...without(entry.id)(entries), entry];
const changed =
  (id: string, change: EntryChange) =>
  (entries: PlanEntry[]): PlanEntry[] =>
    entries.map((entry) => (entry.id === id ? { ...entry, ...change } : entry));

/** The same fields as they were, to take a change back. */
const undoOf = (entry: PlanEntry, change: EntryChange): EntryChange =>
  Object.fromEntries(
    Object.keys(change).map((name) => [name, entry[name as keyof PlanEntry]]),
  );

/** The planned videos of whoever is using the app: a guest or an account. */
export function useCalendar(): Calendar {
  const userId = useWorkspaceId();
  const teamId = useTeamId();
  const client = useQueryClient();
  const changeList = useListChange<PlanEntry>(cloudKeys.calendar);
  const inBrowser = useLocalStore(guestCalendarStore);
  const { data, error, isPending, refetch } = useQuery({
    queryKey: cloudKeys.calendar(userId),
    queryFn: calendarOf(teamId).list,
    enabled: Boolean(userId),
  });

  useEffect(() => {
    if (!userId) moveGuestWeek();
  }, [userId]);

  const latest = useCallback(
    (): PlanEntry[] =>
      userId
        ? (client.getQueryData<PlanEntry[]>(cloudKeys.calendar(userId)) ?? [])
        : guestCalendarStore.get(),
    [userId, client],
  );

  /** False once someone else uses the app, also in a message still on screen. */
  const isMine = useCallback(
    (): boolean => getWorkspaceId() === userId,
    [userId],
  );

  const run = useCallback(
    async (
      next: (entries: PlanEntry[]) => PlanEntry[],
      back: (entries: PlanEntry[]) => PlanEntry[],
      store: () => Promise<unknown>,
      /** For a video that turns out to be deleted: puts it back. */
      putBack?: () => void,
    ): Promise<boolean> => {
      if (!isMine()) return false;
      try {
        // A guest's list is the store itself, so there is nothing to show early.
        await (userId ? changeList(next, back, store) : store());
        return true;
      } catch (problem) {
        // The person may have signed out meanwhile; nothing to say then.
        if (!isMine()) return false;
        const isGone =
          problem instanceof CloudError && problem.problem === 'missing';
        if (putBack && isGone) {
          showToast('This video was deleted on another device.', {
            tone: 'problem',
            action: { label: 'Put it back', run: putBack },
          });
          return false;
        }
        showToast(cloudMessage(problem), {
          tone: 'problem',
          action: {
            label: 'Try again',
            run: () => void run(next, back, store, putBack),
          },
        });
        return false;
      }
    },
    [userId, isMine, changeList],
  );

  const storage = userId ? calendarOf(teamId) : guestCalendar;

  const add = useCallback(
    (entry: PlanEntry) =>
      run(withEntry(entry), without(entry.id), () => storage.add([entry])),
    [run, storage],
  );

  const change = useCallback(
    async (id: string, fields: EntryChange): Promise<boolean> => {
      const before = latest().find((entry) => entry.id === id);
      if (!before) return false;
      return run(
        changed(id, fields),
        changed(id, undoOf(before, fields)),
        () => storage.change(id, fields),
        // With what was just typed, so none of it is lost.
        () => void add({ ...before, ...fields }),
      );
    },
    [run, storage, latest, add],
  );

  const remove = useCallback(
    async (entry: PlanEntry): Promise<boolean> => {
      const done = await run(without(entry.id), withEntry(entry), () =>
        storage.remove(entry.id),
      );
      if (done) {
        showToast(`"${entry.title}" was removed.`, {
          action: { label: 'Undo', run: () => void add(entry) },
        });
      }
      return done;
    },
    [run, storage, add],
  );

  const apply = useCallback<Calendar['apply']>(
    async (added, changes) => {
      const step = async (work: () => Promise<unknown>): Promise<void> => {
        if (!isMine()) throw new CloudError('session');
        await work();
      };
      try {
        await step(() => storage.add(added));
        for (const { id, change: fields } of changes) {
          await step(() => storage.change(id, fields));
        }
      } finally {
        if (userId && isMine()) {
          await client.invalidateQueries({
            queryKey: cloudKeys.calendar(userId),
          });
        }
      }
    },
    [storage, client, userId, isMine],
  );

  return useMemo(
    () => ({
      entries: userId ? (data ?? []) : inBrowser,
      loading: Boolean(userId) && isPending,
      error: userId && error && !data ? cloudMessage(error) : null,
      retry: () => void refetch(),
      add,
      change,
      remove,
      apply,
    }),
    [
      userId,
      data,
      inBrowser,
      isPending,
      error,
      refetch,
      add,
      change,
      remove,
      apply,
    ],
  );
}

export interface CalendarZone {
  /** The zone days and times are shown in. */
  zone: string;
  /** Where the device is now. */
  device: string;
  /** Null when the calendar follows the device. */
  chosen: string | null;
  choose: (zone: string | null) => void;
}

export function useCalendarZone(): CalendarZone {
  const userId = useAccountId();
  const inBrowser = useLocalStore(guestZoneStore);
  const preferences = usePreferences().data;
  const { mutate } = useSavePreferences();
  const chosen = (userId ? preferences?.timeZone : inBrowser) ?? null;
  const device = deviceZone();

  const choose = useCallback(
    (zone: string | null): void => {
      if (!userId) {
        guestZoneStore.set(zone);
        return;
      }
      mutate(
        { timeZone: zone },
        {
          onError: (problem) =>
            showToast(cloudMessage(problem), { tone: 'problem' }),
        },
      );
    },
    [userId, mutate],
  );

  return { zone: chosen ?? device, device, chosen, choose };
}

/** Today in that zone. Changes by itself at midnight, and after a long sleep. */
export function useToday(zone: string): string {
  const [today, setToday] = useState(() => todayIn(zone));
  useEffect(() => {
    const look = (): void => setToday(todayIn(zone));
    look();
    const timer = setInterval(look, 30_000);
    document.addEventListener('visibilitychange', look);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', look);
    };
  }, [zone]);
  return today;
}
