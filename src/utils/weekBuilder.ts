import type { PlanEntry } from '../types/calendar';
import type { Project } from '../types/projects';
import type { Script } from '../types/scripts';
import { purposes, type Purpose, type VideoIdea } from '../types/studio';
import { addDays, daysBetween, isDay } from './dates';
import { createLocalStore } from './localStore';
import {
  effortMinutes,
  minutesFor,
  newEntry,
  parseEntry,
  placeAt,
  type PlacedEntry,
} from './planEntries';
import { isTime } from './timeZone';
import { parseIdea, type SavedIdea } from './workspace';

/**
 * Suggests a week from what the creator wants, the time they have to film, and
 * what they have already made. Nothing here talks to a server or changes the
 * calendar: the result is a preview.
 */

// --- What the creator wants ---------------------------------------------------

export const weekLimits = {
  videos: 7,
  minMinutes: 15,
  maxMinutes: 600,
  topic: 160,
} as const;

export interface WeekWishes {
  /** How many videos should go online that week, planned ones included. */
  videos: number;
  /** The days of that week to film on. */
  filmDays: string[];
  /** Minutes to film on each of those days. */
  minutes: number;
  topic: string;
  goals: Purpose[];
  /** When videos go online, or null for "some time that day". */
  time: string | null;
}

type Fields = Record<string, unknown>;
const isRecord = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const between = (value: unknown, min: number, max: number, usual: number) =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, Math.round(value)))
    : usual;

const parseWishes = (value: unknown): WeekWishes => {
  const wishes = isRecord(value) ? value : {};
  return {
    videos: between(wishes.videos, 1, weekLimits.videos, 3),
    filmDays: Array.isArray(wishes.filmDays)
      ? [...new Set(wishes.filmDays.filter(isDay))].sort().slice(0, 7)
      : [],
    minutes: between(
      wishes.minutes,
      weekLimits.minMinutes,
      weekLimits.maxMinutes,
      120,
    ),
    topic:
      typeof wishes.topic === 'string'
        ? wishes.topic.slice(0, weekLimits.topic)
        : '',
    goals: Array.isArray(wishes.goals)
      ? purposes.filter((goal) => (wishes.goals as unknown[]).includes(goal))
      : [],
    time: isTime(wishes.time) ? wishes.time : null,
  };
};

export const usualWishes = parseWishes(null);

// --- What there is to plan ----------------------------------------------------

/** Rough, like the other filming times; see effortMinutes. */
export const scriptMinutes = ({ scenes }: Pick<Script, 'scenes'>): number =>
  Math.min(180, 15 + 5 * Math.max(1, scenes.length));

export const origins = ['draft', 'script', 'project', 'idea', 'ai'] as const;
/** Where a suggestion comes from: an entry without a day, a script, … */
export type Origin = (typeof origins)[number];

export interface Candidate {
  origin: Origin;
  entry: PlanEntry;
  /** Lower goes first. */
  rank: number;
  /** Words a topic is looked up in. */
  text: string;
}

export interface OwnWork {
  scripts: readonly Script[];
  projects: readonly Project[];
  ideas: readonly SavedIdea[];
}

const projectRanks: Record<Project['status'], number> = {
  recorded: 0,
  ready_to_record: 1,
  in_progress: 3,
  idea: 5,
  published: 9,
};

/**
 * Everything that could be planned, best prepared first. Work that is in the
 * calendar already is left out, whatever day it has there.
 */
export const findCandidates = (
  entries: readonly PlanEntry[],
  { scripts, projects, ideas }: OwnWork,
): Candidate[] => {
  const usedIdeas = new Set(entries.flatMap(({ idea }) => idea?.id ?? []));
  const usedScripts = new Set(
    entries.flatMap(({ scriptId }) => scriptId ?? []),
  );
  const usedProjects = new Set(
    entries.flatMap(({ projectId }) => projectId ?? []),
  );
  const projectOf = (id: string | null) =>
    projects.find((project) => project.id === id);
  const isOver = (project: Project | undefined): boolean =>
    project !== undefined &&
    (project.status === 'published' || project.archivedAt !== null);

  const drafts = entries
    .filter(({ day, status }) => day === null && status !== 'posted')
    .map((entry): Candidate => ({
      origin: 'draft',
      entry,
      rank: entry.status === 'filmed' ? 0 : entry.status === 'todo' ? 2 : 4,
      text: [entry.title, entry.notes, entry.idea?.angle].join(' '),
    }));

  const fromScripts = scripts
    .filter(
      ({ id, projectId }) =>
        !usedScripts.has(id) &&
        !isOver(projectOf(projectId)) &&
        // The project was planned by itself; this is the same video.
        !usedProjects.has(projectId ?? ''),
    )
    .map((script): Candidate => {
      const isFilmed = projectOf(script.projectId)?.status === 'recorded';
      return {
        origin: 'script',
        entry: newEntry({
          id: `script:${script.id}`,
          title: script.title,
          status: isFilmed ? 'filmed' : 'todo',
          platform: script.platform,
          purpose: script.brief.goal,
          filmMinutes: isFilmed ? null : scriptMinutes(script),
          projectId: script.projectId,
          scriptId: script.id,
        }),
        rank: isFilmed ? 0 : script.status === 'approved' ? 1 : 3,
        text: [script.title, script.brief.idea].join(' '),
      };
    });
  const scripted = new Set(
    fromScripts.flatMap(({ entry }) => entry.projectId ?? []),
  );

  const fromProjects = projects
    .filter(
      (project) =>
        !isOver(project) &&
        !usedProjects.has(project.id) &&
        !scripted.has(project.id),
    )
    .map((project): Candidate => ({
      origin: 'project',
      entry: newEntry({
        id: `project:${project.id}`,
        title: project.title,
        status: project.status === 'recorded' ? 'filmed' : 'todo',
        platform: project.platform,
        projectId: project.id,
      }),
      rank: projectRanks[project.status],
      text: [project.title, project.originalIdea].join(' '),
    }));

  const fromIdeas = ideas
    .filter(
      ({ id, projectId }) =>
        // An idea in a project is planned as that project.
        !usedIdeas.has(id) && !projectOf(projectId ?? null),
    )
    .map((idea): Candidate => candidateFromIdea(idea, 'idea', idea.id));

  return [...drafts, ...fromScripts, ...fromProjects, ...fromIdeas];
};

/** An idea as a calendar entry. A name makes the same entry every time. */
export const candidateFromIdea = (
  source: VideoIdea & { purpose?: Purpose },
  origin: 'idea' | 'ai',
  name?: string,
): Candidate => {
  return {
    origin,
    entry: newEntry({
      ...(name ? { id: `idea:${name}`.slice(0, 80) } : {}),
      title: source.title,
      platform: source.platform ?? null,
      purpose: source.purpose ?? source.goal ?? null,
      filmMinutes: effortMinutes[source.effort],
      // Only the idea itself, not where or when it was saved.
      idea: parseIdea(source),
    }),
    rank: origin === 'ai' ? 7 : 6,
    text: [source.title, source.angle, source.series, source.facts].join(' '),
  };
};

// --- The suggestion -----------------------------------------------------------

export interface Proposal {
  origin: Origin;
  /** As it will be in the calendar. Its id never changes, so adding it twice makes one. */
  entry: PlanEntry;
  chosen: boolean;
}

export interface WeekDraft {
  start: string;
  wishes: WeekWishes;
  proposals: Proposal[];
  /** Own work there was no filming time left for. */
  leftOut: string[];
  /** Set while the choice is being saved, so a broken-off try is noticed. */
  isApplying: boolean;
}

export const weekDays = (start: string): string[] =>
  Array.from({ length: 7 }, (_, index) => addDays(start, index));

/** Short words match everything, so only longer ones are looked for. */
const topicWords = (topic: string): string[] =>
  topic
    .toLocaleLowerCase()
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter((word) => word.length > 3);

/** The days to post on: as far apart as possible, none before it is filmed. */
const pickPostDays = (
  days: readonly string[],
  taken: readonly string[],
  earliest: readonly string[],
): string[] => {
  const free = days.filter((day) => !taken.includes(day));
  let best: { days: string[]; score: number[] } | null = null;
  const isHigher = (score: number[], other: number[]): boolean => {
    const at = score.findIndex((value, index) => value !== other[index]);
    return at >= 0 && score[at] > other[at];
  };
  // At most 7 free days, so every choice can simply be looked at.
  for (let choice = 0; choice < 1 << free.length; choice += 1) {
    const picked = free.filter((_, index) => choice & (1 << index));
    if (picked.length !== earliest.length) continue;
    if (picked.some((day, index) => day < earliest[index])) continue;
    const all = [...picked, ...new Set(taken)].sort();
    const gaps = all.slice(1).map((day, index) => daysBetween(all[index], day));
    const score = [
      Math.min(7, ...gaps),
      -gaps.reduce((sum, gap) => sum + gap * gap, 0),
      // Otherwise the earlier week, so there is time to spare at the end.
      -picked.reduce((sum, day) => sum + daysBetween(days[0], day), 0),
    ];
    if (!best || isHigher(score, best.score)) best = { days: picked, score };
  }
  if (best) return best.days;
  // Not enough free days after filming: share days, the emptiest first.
  const counts = new Map(
    days.map((day) => [day, taken.filter((item) => item === day).length]),
  );
  return earliest.map((from) => {
    const [day] = days
      .filter((item) => item >= from)
      .sort(
        (a, b) =>
          (counts.get(a) ?? 0) - (counts.get(b) ?? 0) || a.localeCompare(b),
      );
    const chosen = day ?? days[days.length - 1];
    counts.set(chosen, (counts.get(chosen) ?? 0) + 1);
    return chosen;
  });
};

export interface WeekRequest {
  start: string;
  wishes: WeekWishes;
  /** The calendar, with what was already chosen for this week. */
  entries: readonly PlacedEntry[];
  candidates: readonly Candidate[];
  zone: string;
  /** For new ideas: places them on the emptiest filming day, even if it is full. */
  placeAll?: boolean;
}

/** How many more videos the week needs to have as many as were asked for. */
export const openPlaces = (
  { videos }: WeekWishes,
  start: string,
  entries: readonly PlacedEntry[],
): number => {
  const days = weekDays(start);
  const planned = entries.filter(
    ({ shown }) => shown.day !== null && days.includes(shown.day),
  );
  return Math.max(0, videos - planned.length);
};

/** What is left of each filming day after the videos already planned for it. */
export const freeMinutes = (
  { filmDays, minutes }: WeekWishes,
  entries: readonly PlanEntry[],
): Map<string, number> =>
  new Map(
    [...filmDays]
      .sort()
      .map((day) => [
        day,
        Math.max(
          0,
          minutes -
            entries
              .filter(({ filmDay }) => filmDay === day)
              .reduce((sum, entry) => sum + minutesFor(entry), 0),
        ),
      ]),
  );

export const buildWeek = ({
  start,
  wishes,
  entries,
  candidates,
  zone,
  placeAll = false,
}: WeekRequest): Pick<WeekDraft, 'proposals' | 'leftOut'> => {
  const days = weekDays(start);
  const open = openPlaces(wishes, start, entries);
  const words = topicWords(wishes.topic);
  const score = ({ entry, rank, text }: Candidate): number => {
    const isOnTopic = words.some((word) =>
      text.toLocaleLowerCase().includes(word),
    );
    const isWanted =
      entry.purpose !== null && wishes.goals.includes(entry.purpose);
    // What the week is about beats how far a video is, a goal only helps out.
    return rank - (isOnTopic ? 10 : 0) - (isWanted ? 1.5 : 0);
  };
  const ordered = [...candidates].sort(
    (a, b) => score(a) - score(b) || a.entry.createdAt - b.entry.createdAt,
  );

  const free = freeMinutes(wishes, entries);
  const picked: Array<{ candidate: Candidate; filmDay: string | null }> = [];
  const leftOut: string[] = [];
  for (const candidate of ordered) {
    if (picked.length === open) break;
    const { entry } = candidate;
    const minutes = minutesFor(entry);
    // A filming day that was already chosen stays, when it is in this week.
    const filmDay =
      minutes === 0
        ? null
        : entry.filmDay && days.includes(entry.filmDay)
          ? entry.filmDay
          : ([...free].find(([, left]) => left >= minutes)?.[0] ?? null);
    if (minutes > 0 && filmDay === null && !placeAll) {
      leftOut.push(entry.title);
      continue;
    }
    const [emptiest] = [...free].sort((a, b) => b[1] - a[1]);
    const day = filmDay ?? (minutes > 0 ? (emptiest?.[0] ?? null) : null);
    if (day) free.set(day, (free.get(day) ?? 0) - minutes);
    picked.push({ candidate, filmDay: day });
  }

  // Filmed ones can go first; the others need a day to be edited.
  const lastDay = days[days.length - 1];
  const inOrder = picked
    .map(({ candidate, filmDay }) => ({
      candidate,
      filmDay,
      earliest: !filmDay
        ? days[0]
        : filmDay < lastDay
          ? addDays(filmDay, 1)
          : filmDay,
    }))
    .sort((a, b) => a.earliest.localeCompare(b.earliest));
  const taken = entries.flatMap(({ shown }) =>
    shown.day && days.includes(shown.day) ? [shown.day] : [],
  );
  const postDays = pickPostDays(
    days,
    taken,
    inOrder.map(({ earliest }) => earliest),
  );

  return {
    proposals: inOrder.map(({ candidate, filmDay }, index) => ({
      origin: candidate.origin,
      chosen: true,
      entry: {
        ...candidate.entry,
        ...placeAt(postDays[index], wishes.time, zone),
        status:
          candidate.entry.status === 'draft' ? 'todo' : candidate.entry.status,
        filmDay: filmDay ?? candidate.entry.filmDay,
        filmMinutes: filmDay
          ? minutesFor(candidate.entry)
          : candidate.entry.filmMinutes,
      },
    })),
    leftOut: leftOut.slice(0, 20),
  };
};

/** The next Monday, or today when the week has just started. */
export const suggestStart = (today: string): string => {
  const [year, month, date] = today.split('-').map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, date)).getUTCDay();
  // Monday to Wednesday there is still a week to plan; later, plan the next.
  return weekday >= 1 && weekday <= 3
    ? today
    : addDays(today, (8 - weekday) % 7);
};

/** Filming days kept from last time, moved to the week being planned. */
export const moveFilmDays = (
  filmDays: readonly string[],
  start: string,
): string[] => {
  const weekday = (day: string): number =>
    ((daysBetween('2024-01-01', day) % 7) + 7) % 7;
  const wanted = new Set(filmDays.map(weekday));
  return weekDays(start).filter((day) => wanted.has(weekday(day)));
};

// --- Kept in this browser -------------------------------------------------------

/** What was asked for last time, so next week starts from it. */
export const wishesStore = createLocalStore('hooklab_week_wishes', parseWishes);

/** The preview survives a reload, and a save that broke off half-way. */
export const weekDraftStore = createLocalStore(
  'hooklab_week_draft',
  (value): WeekDraft | null => {
    if (!isRecord(value) || !isDay(value.start)) return null;
    const proposals = (Array.isArray(value.proposals) ? value.proposals : [])
      .flatMap((item: unknown): Proposal[] => {
        if (!isRecord(item)) return [];
        const entry = parseEntry(item.entry);
        const origin = origins.find((name) => name === item.origin);
        return entry && origin
          ? [{ origin, entry, chosen: item.chosen !== false }]
          : [];
      })
      .slice(0, 14);
    return {
      start: value.start,
      wishes: parseWishes(value.wishes),
      proposals,
      leftOut: (Array.isArray(value.leftOut) ? value.leftOut : [])
        .filter((item): item is string => typeof item === 'string')
        .slice(0, 20),
      isApplying: value.isApplying === true,
    };
  },
);
