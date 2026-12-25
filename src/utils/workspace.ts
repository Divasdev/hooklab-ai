import {
  creatorGoals,
  creatorTypes,
  maxNicheLength,
  type CreatorContext,
  type CreatorGoal,
  type CreatorProfile,
  type CreatorType,
  type VoiceProfile,
} from '../types/creator';
import { languages, platforms } from '../types/hooks';
import { verdicts, type Verdict } from '../types/results';
import type { HookLanguage, Platform } from '../types/hooks';
import {
  efforts,
  ideaStarts,
  purposes,
  studioLimits,
  type Effort,
  type IdeaStart,
  type IdeaWishes,
  type PlannedVideo,
  type Purpose,
  type VideoIdea,
} from '../types/studio';
import { getAccountState } from './account';
import { dnaStore } from './creatorDna';
import { isDay } from './dates';
import { createId, createLocalStore } from './localStore';
import { winsStore } from './wins';

/**
 * Everything the creator builds up: who they are, their ideas, week and results. It is kept in this browser, apart
 * from what an account saves (see services/). Stored data can be old, edited or
 * from a backup, so each reader keeps what is valid and drops the rest.
 */
type Fields = Record<string, unknown>;

const isRecord = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown, max: number): string =>
  typeof value === 'string' ? value.slice(0, max) : '';
const texts = (value: unknown, count: number, max: number): string[] =>
  Array.isArray(value)
    ? value
        .map((item) => text(item, max))
        .filter(Boolean)
        .slice(0, count)
    : [];
const oneOf = <T extends string>(
  allowed: readonly T[],
  value: unknown,
): T | undefined => allowed.find((item) => item === value);
const list = <T>(
  value: unknown,
  parse: (item: unknown) => T | null,
  max: number,
): T[] =>
  Array.isArray(value)
    ? value.flatMap((item) => parse(item) ?? []).slice(0, max)
    : [];
const time = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : Date.now();

// --- Who the creator is -----------------------------------------------------

export const parseProfile = (value: unknown): CreatorProfile | null => {
  if (!isRecord(value)) return null;
  const type = oneOf<CreatorType>(creatorTypes, value.type);
  const niche = text(value.niche, maxNicheLength).trim();
  if (!type || (type === 'other' && !niche)) return null;
  return {
    type,
    niche,
    platform: oneOf<Platform>(platforms, value.platform) ?? 'Instagram Reels',
    language: oneOf<HookLanguage>(languages, value.language) ?? 'English',
    goal: oneOf<CreatorGoal>(creatorGoals, value.goal) ?? 'grow',
  };
};

export const profileStore = createLocalStore(
  'hooklab_creator_profile',
  parseProfile,
);

export const voiceStore = createLocalStore(
  'hooklab_voice',
  (value): VoiceProfile | null => {
    if (!isRecord(value)) return null;
    const summary = text(value.summary, 300);
    const traits = texts(value.traits, 6, 120);
    if (!summary || traits.length === 0) return null;
    return {
      summary,
      traits,
      avoid: texts(value.avoid, 5, 120),
      phrases: texts(value.phrases, 8, 60),
      sample: text(value.sample, 240),
    };
  },
);

/** The scripts the voice was learned from, kept so they can be added to. */
export const voiceSamplesStore = createLocalStore(
  'hooklab_voice_samples',
  (value): string[] =>
    texts(value, studioLimits.maxSamples, studioLimits.sample),
);

// --- Ideas ------------------------------------------------------------------

/** An idea that can be told apart from every other one. */
export type KnownIdea = VideoIdea & { id: string };

export const parseIdea = (value: unknown): KnownIdea | null => {
  if (!isRecord(value)) return null;
  const title = text(value.title, studioLimits.title);
  if (!title.trim()) return null;
  const fillIn = text(value.fill_in, 200);
  const numbers = texts(value.check_numbers, 5, 40);
  const goal = oneOf<Purpose>(purposes, value.goal);
  const facts = text(value.facts, studioLimits.facts);
  const series = text(value.series, studioLimits.series);
  const platform = oneOf<Platform>(platforms, value.platform);
  const language = oneOf<HookLanguage>(languages, value.language);
  const because = text(value.because, 200);
  return {
    // Ideas from before they had one get the same id every time they are read.
    id: text(value.id, 80) || `title:${title.slice(0, 74)}`,
    title,
    // Only a creator's own idea can be without these.
    angle: text(value.angle, 400),
    hook: text(value.hook, 300),
    format: text(value.format, 40) || 'Short video',
    shots: texts(value.shots, 8, 200),
    effort: oneOf<Effort>(efforts, value.effort) ?? 'medium',
    ...(fillIn ? { fill_in: fillIn } : {}),
    ...(numbers.length > 0 ? { check_numbers: numbers } : {}),
    ...(goal ? { goal } : {}),
    ...(facts ? { facts } : {}),
    ...(series ? { series } : {}),
    ...(because ? { because } : {}),
    ...(platform ? { platform } : {}),
    ...(language ? { language } : {}),
  };
};

export interface IdeaBatch {
  day: string;
  focus: string;
  ideas: KnownIdea[];
  /** What was asked for besides the text, so one idea can be asked again. */
  wishes: IdeaWishes;
}

const parseWishes = (value: unknown): IdeaWishes => {
  const wishes = isRecord(value) ? value : {};
  return Object.fromEntries(
    Object.entries({
      start: oneOf<IdeaStart>(ideaStarts, wishes.start),
      effort: oneOf<Effort>(efforts, wishes.effort),
      goal: oneOf<Purpose>(purposes, wishes.goal),
      platform: oneOf<Platform>(platforms, wishes.platform),
      language: oneOf<HookLanguage>(languages, wishes.language),
    }).filter(([, wish]) => wish !== undefined),
  );
};

export const ideasStore = createLocalStore(
  'hooklab_ideas_today',
  (value): IdeaBatch | null => {
    if (!isRecord(value) || !isDay(value.day)) return null;
    const ideas = list(value.ideas, parseIdea, studioLimits.ideas);
    return {
      day: value.day,
      focus: text(value.focus, studioLimits.focus),
      ideas,
      wishes: parseWishes(value.wishes),
    };
  },
);

export interface SavedIdea extends KnownIdea {
  createdAt: number;
  /** The project it belongs to. Only accounts have projects. */
  projectId?: string | null;
}

/** For a browser. An account has room for more. */
export const savedIdeaLimit = 100;
export const savedIdeasStore = createLocalStore(
  'hooklab_saved_ideas',
  (value): SavedIdea[] =>
    list(
      value,
      (item) => {
        const idea = parseIdea(item);
        if (!idea || !isRecord(item)) return null;
        return {
          ...idea,
          createdAt: time(item.createdAt),
        };
      },
      savedIdeaLimit,
    ),
);

/**
 * Ideas marked "Not for me", newest first. Their titles are sent along so they
 * don't come back. Older versions of the app kept only the titles.
 */
export const dismissedLimit = 50;
export const dismissedStore = createLocalStore(
  'hooklab_dismissed_ideas',
  (value): KnownIdea[] =>
    list(
      value,
      (item) => parseIdea(typeof item === 'string' ? { title: item } : item),
      dismissedLimit,
    ),
);

/** What new ideas should steer clear of: rejected first, then recently seen. */
export const titlesToAvoid = (saved: readonly VideoIdea[]): string[] =>
  [
    ...new Set(
      [
        ...dismissedStore.get().slice(0, 12),
        ...(ideasStore.get()?.ideas ?? []),
        ...saved,
        ...dismissedStore.get().slice(12),
      ].map(({ title }) => title),
    ),
  ].slice(0, studioLimits.avoid);

// --- The week plan from before the calendar -----------------------------------

export const videoStatuses = ['todo', 'filmed', 'posted'] as const;
export type VideoStatus = (typeof videoStatuses)[number];

export interface ScheduledVideo extends PlannedVideo {
  id: string;
  day: string;
  status: VideoStatus;
}

/** Only read now: utils/guestCalendar and the Plan page copy it from here. */
export interface WeekPlan {
  theme: string;
  startDay: string;
  videos: ScheduledVideo[];
}

export const weekStore = createLocalStore(
  'hooklab_week_plan',
  (value): WeekPlan | null => {
    if (!isRecord(value) || !isDay(value.startDay)) return null;
    const startDay = value.startDay;
    const videos = list(
      value.videos,
      (item): ScheduledVideo | null => {
        const idea = parseIdea(item);
        if (!idea || !isRecord(item)) return null;
        return {
          ...idea,
          id: text(item.id, 80) || createId(),
          purpose: oneOf<Purpose>(purposes, item.purpose) ?? 'reach',
          day: isDay(item.day) ? item.day : startDay,
          status: oneOf<VideoStatus>(videoStatuses, item.status) ?? 'todo',
        };
      },
      studioLimits.maxVideos,
    );
    return videos.length > 0
      ? { theme: text(value.theme, 160), startDay, videos }
      : null;
  },
);

// --- The list of posted hooks from before posted videos -----------------------

/** Only read now: utils/browserResults carries these over to posted videos. */
export interface PostedHook {
  id: string;
  text: string;
  framework: string;
  platform: Platform;
  day: string;
  views?: number;
  verdict?: Verdict;
}

export const postedLimit = 200;
const parsePosted = (item: unknown): PostedHook | null => {
  if (!isRecord(item)) return null;
  const hook = text(item.text, 400).trim();
  const platform = oneOf<Platform>(platforms, item.platform);
  if (!hook || !platform || !isDay(item.day)) return null;
  const verdict = oneOf<Verdict>(verdicts, item.verdict);
  const views = item.views;
  return {
    id: text(item.id, 80) || createId(),
    text: hook,
    framework: text(item.framework, 80),
    platform,
    day: item.day,
    ...(verdict ? { verdict } : {}),
    ...(typeof views === 'number' && Number.isFinite(views) && views >= 0
      ? { views: Math.round(views) }
      : {}),
  };
};
export const resultsStore = createLocalStore(
  'hooklab_results',
  (value): PostedHook[] => list(value, parsePosted, postedLimit),
  { everywhere: true },
);

// --- What is sent with a request ----------------------------------------------

/**
 * Voice and past winners only leave the browser when Pro will use them. Creator
 * DNA is there for people with an account, and only the parts a prompt can use.
 */
export const buildCreatorContext = (): CreatorContext | undefined => {
  const profile = profileStore.get();
  if (!profile) return undefined;
  const dna = dnaStore.get();
  const basics = { profile, ...(dna ? { dna } : {}) };
  if (getAccountState().status?.plan !== 'pro') return basics;
  const voice = voiceStore.get();
  const { hooks, reasons } = winsStore.get();
  return {
    ...basics,
    ...(voice ? { voice } : {}),
    ...(hooks.length > 0 ? { winners: hooks } : {}),
    ...(reasons.length > 0 ? { reasons } : {}),
  };
};
