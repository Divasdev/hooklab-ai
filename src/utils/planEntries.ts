import { platforms, type Platform } from '../types/hooks';
import {
  entryLimits,
  entryStatuses,
  type EntryChange,
  type EntryStatus,
  type PlanEntry,
} from '../types/calendar';
import {
  purposes,
  type Effort,
  type Purpose,
  type VideoIdea,
} from '../types/studio';
import { isDay } from './dates';
import { createId } from './localStore';
import { isTime, isZone, momentOf, wallAt } from './timeZone';
import { parseIdea, type ScheduledVideo } from './workspace';

type Fields = Record<string, unknown>;
const isRecord = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const oneOf = <T extends string>(
  allowed: readonly T[],
  value: unknown,
): T | null => allowed.find((item) => item === value) ?? null;
const words = (value: unknown, max: number): string =>
  typeof value === 'string' ? value.slice(0, max) : '';
const idOrNull = (value: unknown): string | null =>
  typeof value === 'string' && value ? value.slice(0, 80) : null;

const readMinutes = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(
        entryLimits.maxFilmMinutes,
        Math.max(entryLimits.minFilmMinutes, Math.round(value)),
      )
    : null;

/** Keeps what is valid. Null when there is nothing to show. */
export const parseEntry = (value: unknown): PlanEntry | null => {
  if (!isRecord(value)) return null;
  const title = words(value.title, entryLimits.title).trim();
  if (!title) return null;
  const day = isDay(value.day) ? value.day : null;
  const isTimed = day !== null && isTime(value.time) && isZone(value.zone);
  return {
    id: idOrNull(value.id) ?? createId(),
    title,
    status: oneOf<EntryStatus>(entryStatuses, value.status) ?? 'todo',
    platform: oneOf<Platform>(platforms, value.platform),
    purpose: oneOf<Purpose>(purposes, value.purpose),
    day,
    time: isTimed ? (value.time as string) : null,
    zone: isTimed ? (value.zone as string) : null,
    filmDay: isDay(value.filmDay) ? value.filmDay : null,
    filmMinutes: readMinutes(value.filmMinutes),
    notes: words(value.notes, entryLimits.notes),
    idea: parseIdea(value.idea),
    projectId: idOrNull(value.projectId),
    scriptId: idOrNull(value.scriptId),
    createdAt:
      typeof value.createdAt === 'number' && Number.isFinite(value.createdAt)
        ? value.createdAt
        : 0,
  };
};

export const newEntry = (
  fields: Partial<PlanEntry> & { title: string },
): PlanEntry => ({
  status: 'todo',
  platform: null,
  purpose: null,
  day: null,
  time: null,
  zone: null,
  filmDay: null,
  filmMinutes: null,
  notes: '',
  idea: null,
  projectId: null,
  scriptId: null,
  createdAt: Date.now(),
  ...fields,
  id: fields.id ?? createId(),
  title: fields.title.trim().slice(0, entryLimits.title),
});

// --- Filming time -------------------------------------------------------------

/**
 * How long filming takes, set-up included. Rough on purpose: the creator can
 * change it for each video, and the amounts are listed in BUILD_PROGRESS.md.
 */
export const effortMinutes: Record<Effort, number> = {
  quick: 30,
  medium: 90,
  big: 180,
};
export const usualMinutes = 60;

/** The time an entry takes to film; nothing when it is filmed. */
export const minutesFor = (entry: PlanEntry): number =>
  entry.status === 'filmed' || entry.status === 'posted'
    ? 0
    : (entry.filmMinutes ??
      (entry.idea ? effortMinutes[entry.idea.effort] : usualMinutes));

// --- Where it is shown ----------------------------------------------------------

/** The day and time it is shown on, in the calendar's own time zone. */
export const placeOf = (
  { day, time, zone: meantIn }: Pick<PlanEntry, 'day' | 'time' | 'zone'>,
  zone: string,
): { day: string | null; time: string | null } =>
  day && time && meantIn && meantIn !== zone
    ? wallAt(momentOf(day, time, meantIn), zone)
    : { day, time };

/** What to store so that it shows on this day and time in the calendar. */
export const placeAt = (
  day: string | null,
  time: string | null,
  zone: string,
): Pick<PlanEntry, 'day' | 'time' | 'zone'> =>
  day && time ? { day, time, zone } : { day, time: null, zone: null };

/** Moves it to another day of the calendar and keeps the time shown there. */
export const moveTo = (
  entry: PlanEntry,
  day: string | null,
  zone: string,
): EntryChange => placeAt(day, placeOf(entry, zone).time, zone);

/** An entry as the calendar shows it: with its place in the calendar's zone. */
export type PlacedEntry = PlanEntry & {
  shown: { day: string | null; time: string | null };
};

export const placeEntries = (
  entries: readonly PlanEntry[],
  zone: string,
): PlacedEntry[] =>
  entries
    .map((entry) => ({ ...entry, shown: placeOf(entry, zone) }))
    .sort(
      (a, b) =>
        (a.shown.day ?? '9999').localeCompare(b.shown.day ?? '9999') ||
        // Without a time first: it can be done all day.
        (a.shown.time ?? '').localeCompare(b.shown.time ?? '') ||
        a.createdAt - b.createdAt ||
        a.id.localeCompare(b.id),
    );

/** What happens on one day: videos to post, and videos to film for later. */
export interface DayPlan {
  post: PlacedEntry[];
  film: PlacedEntry[];
}

export const planOfDay = (
  entries: readonly PlacedEntry[],
  day: string,
): DayPlan => ({
  post: entries.filter(({ shown }) => shown.day === day),
  film: entries.filter(
    ({ filmDay, status }) =>
      filmDay === day && status !== 'filmed' && status !== 'posted',
  ),
});

export const isLate = (entry: PlacedEntry, today: string): boolean =>
  entry.shown.day !== null &&
  entry.shown.day < today &&
  entry.status !== 'posted';

/** The week plan from before the calendar. Its ids make copying repeatable. */
export const weekEntryId = (video: Pick<ScheduledVideo, 'id'>): string =>
  `week:${video.id}`.slice(0, 80);

export const entryFromVideo = (video: ScheduledVideo): PlanEntry => {
  const { purpose, day, status, ...idea } = video;
  return newEntry({
    id: weekEntryId(video),
    title: video.title,
    status,
    purpose,
    day,
    platform: video.platform ?? null,
    idea: idea satisfies VideoIdea,
  });
};
