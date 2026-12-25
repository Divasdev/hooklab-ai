import { entryLimits, type PlanEntry } from '../types/calendar';
import { CloudError } from '../services/cloud';
import type { CalendarStorage } from '../services/calendarService';
import { createLocalStore } from './localStore';
import { entryFromVideo, parseEntry, weekEntryId } from './planEntries';
import { isZone } from './timeZone';
import { weekStore } from './workspace';

/** A guest's calendar, in this browser only. */
export const guestCalendarStore = createLocalStore(
  'hooklab_calendar',
  (value): PlanEntry[] => {
    const seen = new Set<string>();
    return (Array.isArray(value) ? value : [])
      .flatMap((item) => parseEntry(item) ?? [])
      .filter(({ id }) => !seen.has(id) && seen.add(id))
      .slice(0, entryLimits.guest);
  },
);

/** The zone the calendar is shown in. Null follows the device. */
export const guestZoneStore = createLocalStore(
  'hooklab_time_zone',
  (value): string | null => (isZone(value) ? value : null),
);

const keep = (change: (entries: PlanEntry[]) => PlanEntry[]): void => {
  const before = guestCalendarStore.get();
  if (guestCalendarStore.set(change)) return;
  guestCalendarStore.set(before);
  throw new CloudError(
    'full',
    "This browser's storage is full, so that isn't saved. Delete something you no longer need first.",
  );
};

const later = <T>(work: () => T): Promise<T> =>
  new Promise((resolve) => resolve(work()));

export const guestCalendar: CalendarStorage = {
  list: () => later(() => guestCalendarStore.get()),

  add: (entries) =>
    later(() => {
      const known = new Set(guestCalendarStore.get().map(({ id }) => id));
      const fresh = entries.filter(({ id }) => !known.has(id));
      if (known.size + fresh.length > entryLimits.guest) {
        throw new CloudError(
          'full',
          `This browser keeps ${entryLimits.guest} planned videos. Delete some old ones first.`,
        );
      }
      if (fresh.length > 0) keep((current) => [...current, ...fresh]);
      return fresh.length;
    }),

  change: (id, change) =>
    later(() => {
      if (!guestCalendarStore.get().some((entry) => entry.id === id)) {
        throw new CloudError('missing');
      }
      keep((entries) =>
        entries.map((entry) =>
          entry.id === id ? { ...entry, ...change } : entry,
        ),
      );
    }),

  remove: (id) =>
    later(() => keep((entries) => entries.filter((entry) => entry.id !== id))),
};

// --- The week plan from before the calendar -----------------------------------

/**
 * Which videos of the old plan were copied, or left out on purpose. A copy that
 * was deleted later must not come back. The old plan itself is never changed.
 */
export const settledWeekStore = createLocalStore(
  'hooklab_week_settled',
  (value): string[] =>
    (Array.isArray(value) ? value : [])
      .filter((id): id is string => typeof id === 'string')
      .slice(-200),
);

export const findOldWeek = (): PlanEntry[] => {
  const settled = new Set(settledWeekStore.get());
  return (weekStore.get()?.videos ?? [])
    .filter((video) => !settled.has(weekEntryId(video)))
    .map(entryFromVideo);
};

export const settleOldWeek = (entries: readonly PlanEntry[]): void => {
  settledWeekStore.set((ids) => [
    ...new Set([...ids, ...entries.map(({ id }) => id)]),
  ]);
};

/** For a guest: the old plan simply shows up in the calendar. */
export const moveGuestWeek = (): void => {
  const entries = findOldWeek();
  if (entries.length === 0) return;
  void guestCalendar.add(entries).then(
    () => settleOldWeek(entries),
    // No room: it stays where it is and is tried again next time.
    () => undefined,
  );
};
