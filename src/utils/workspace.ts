import {
  creatorGoals,
  creatorTypes,
  maxNicheLength,
  maxWinners,
  type CreatorContext,
  type CreatorGoal,
  type CreatorProfile,
  type CreatorType,
  type VoiceProfile,
} from '../types/creator';
import { languages, platforms } from '../types/hooks';
import type { HookLanguage, Platform } from '../types/hooks';
import {
  efforts,
  purposes,
  studioLimits,
  type Effort,
  type PlannedVideo,
  type Purpose,
  type VideoIdea,
} from '../types/studio';
import { getAccountState } from './account';
import { dnaStore } from './creatorDna';
import { addDays, isDay, toDay } from './dates';
import { createId, createLocalStore } from './localStore';

/**
 * Everything the creator builds up: who they are, their ideas, chat, week and
 * results. It is kept in this browser, apart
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

export const parseIdea = (value: unknown): VideoIdea | null => {
  if (!isRecord(value)) return null;
  const title = text(value.title, studioLimits.title);
  const angle = text(value.angle, 400);
  const hook = text(value.hook, 300);
  if (!title || !angle || !hook) return null;
  const fillIn = text(value.fill_in, 200);
  const numbers = texts(value.check_numbers, 5, 40);
  return {
    title,
    angle,
    hook,
    format: text(value.format, 40) || 'Short video',
    shots: texts(value.shots, 5, 200),
    effort: oneOf<Effort>(efforts, value.effort) ?? 'medium',
    ...(fillIn ? { fill_in: fillIn } : {}),
    ...(numbers.length > 0 ? { check_numbers: numbers } : {}),
  };
};

export interface IdeaBatch {
  day: string;
  focus: string;
  ideas: VideoIdea[];
}

export const ideasStore = createLocalStore(
  'hooklab_ideas_today',
  (value): IdeaBatch | null => {
    if (!isRecord(value) || !isDay(value.day)) return null;
    const ideas = list(value.ideas, parseIdea, studioLimits.ideas);
    return {
      day: value.day,
      focus: text(value.focus, studioLimits.focus),
      ideas,
    };
  },
);

export interface SavedIdea extends VideoIdea {
  id: string;
  createdAt: number;
}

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
          id: text(item.id, 80) || createId(),
          createdAt: time(item.createdAt),
        };
      },
      savedIdeaLimit,
    ),
);

export const toggleSavedIdea = (idea: VideoIdea): void => {
  savedIdeasStore.set((saved) =>
    saved.some(({ title }) => title === idea.title)
      ? saved.filter(({ title }) => title !== idea.title)
      : [{ ...idea, id: createId(), createdAt: Date.now() }, ...saved].slice(
          0,
          savedIdeaLimit,
        ),
  );
};

/** Titles marked "Not for me", newest first; sent so they don't come back. */
export const dismissedStore = createLocalStore(
  'hooklab_dismissed_ideas',
  (value): string[] => texts(value, studioLimits.avoid, studioLimits.title),
);

export const dismissIdea = (idea: VideoIdea): void => {
  dismissedStore.set((titles) =>
    [idea.title, ...titles.filter((title) => title !== idea.title)].slice(
      0,
      studioLimits.avoid,
    ),
  );
  ideasStore.set((batch) =>
    batch
      ? {
          ...batch,
          ideas: batch.ideas.filter(({ title }) => title !== idea.title),
        }
      : batch,
  );
};

/** What new ideas should steer clear of: rejected first, then recently seen. */
export const titlesToAvoid = (): string[] =>
  [
    ...new Set([
      ...dismissedStore.get(),
      ...(ideasStore.get()?.ideas ?? []).map(({ title }) => title),
      ...savedIdeasStore.get().map(({ title }) => title),
    ]),
  ].slice(0, studioLimits.avoid);

/** The text an idea starts with on the Create page. */
export const ideaToScript = (idea: VideoIdea): string =>
  `${idea.title}\n${idea.angle}\nFirst line idea: ${idea.hook}`;

// --- Ask --------------------------------------------------------------------

export interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  suggestions?: string[];
  video_idea?: string;
}

export const chatTurnLimit = 40;
export const chatStore = createLocalStore('hooklab_chat', (value): ChatTurn[] =>
  list(
    value,
    (item) => {
      if (!isRecord(item)) return null;
      const role = oneOf(['user', 'assistant'] as const, item.role);
      const message = text(item.text, studioLimits.answer);
      if (!role || !message) return null;
      const idea = text(item.video_idea, 500);
      return {
        id: text(item.id, 80) || createId(),
        role,
        text: message,
        ...(role === 'assistant'
          ? {
              suggestions: texts(item.suggestions, 3, 80),
              ...(idea ? { video_idea: idea } : {}),
            }
          : {}),
      };
    },
    chatTurnLimit,
  ),
);

// --- The week ---------------------------------------------------------------

export const videoStatuses = ['todo', 'filmed', 'posted'] as const;
export type VideoStatus = (typeof videoStatuses)[number];

export interface ScheduledVideo extends PlannedVideo {
  id: string;
  day: string;
  status: VideoStatus;
}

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

/** Spreads the videos over seven days, leaving gaps between them. */
export const scheduleWeek = (
  theme: string,
  videos: PlannedVideo[],
  startDay: string,
): WeekPlan => ({
  theme,
  startDay,
  videos: videos.map((video, index) => ({
    ...video,
    id: createId(),
    day: addDays(startDay, Math.floor((index * 7) / videos.length)),
    status: 'todo',
  })),
});

// --- Results ----------------------------------------------------------------

export const verdicts = ['worked', 'average', 'flopped'] as const;
export type Verdict = (typeof verdicts)[number];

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
);

export const isPosted = (
  posted: PostedHook[],
  hook: string,
  platform: Platform,
): boolean =>
  posted.some((item) => item.text === hook && item.platform === platform);

export const togglePosted = (
  hook: Pick<PostedHook, 'text' | 'framework' | 'platform'>,
): boolean => {
  const added = !isPosted(resultsStore.get(), hook.text, hook.platform);
  resultsStore.set((posted) =>
    added
      ? [{ ...hook, id: createId(), day: toDay() }, ...posted].slice(
          0,
          postedLimit,
        )
      : posted.filter(
          (item) => item.text !== hook.text || item.platform !== hook.platform,
        ),
  );
  return added;
};

/** For hooks written before HookLab, or changed before posting. */
export const addPosted = (
  hook: Omit<PostedHook, 'id' | 'day'> & { day?: string },
): void => {
  resultsStore.set((posted) =>
    [{ day: toDay(), ...hook, id: createId() }, ...posted].slice(
      0,
      postedLimit,
    ),
  );
};

export const removePosted = (id: string): void => {
  resultsStore.set((posted) => posted.filter((item) => item.id !== id));
};

export const updateScheduled = (
  id: string,
  change: Partial<Pick<ScheduledVideo, 'day' | 'status'>>,
): void => {
  weekStore.set((plan) =>
    plan
      ? {
          ...plan,
          videos: plan.videos.map((video) =>
            video.id === id ? { ...video, ...change } : video,
          ),
        }
      : plan,
  );
};

export const updatePosted = (
  id: string,
  change: Partial<Pick<PostedHook, 'verdict' | 'views'>>,
): void => {
  resultsStore.set((posted) =>
    posted.map((item) => (item.id === id ? { ...item, ...change } : item)),
  );
};

/** Posted at least two days ago and still without a result. */
export const waitingForResult = (
  posted: PostedHook[],
  today: string = toDay(),
): PostedHook[] => {
  const cutOff = addDays(today, -2);
  return posted.filter((item) => !item.verdict && item.day <= cutOff);
};

export const pickWinners = (posted: PostedHook[]): PostedHook[] =>
  posted
    .filter((item) => item.verdict === 'worked')
    .sort((a, b) => (b.views ?? 0) - (a.views ?? 0))
    .slice(0, maxWinners);

export interface FrameworkRecord {
  framework: string;
  worked: number;
  total: number;
}

/** Fewer than this and a pattern is only luck. */
export const resultsForPattern = 5;

export const frameworkRecords = (posted: PostedHook[]): FrameworkRecord[] => {
  const judged = posted.filter((item) => item.verdict && item.framework);
  if (judged.length < resultsForPattern) return [];
  const records = new Map<string, FrameworkRecord>();
  for (const { framework, verdict } of judged) {
    const record = records.get(framework) ?? { framework, worked: 0, total: 0 };
    record.total += 1;
    if (verdict === 'worked') record.worked += 1;
    records.set(framework, record);
  }
  return [...records.values()]
    .filter(({ total }) => total >= 2)
    .sort(
      (a, b) => b.worked / b.total - a.worked / a.total || b.total - a.total,
    )
    .slice(0, 5);
};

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
  const winners = pickWinners(resultsStore.get()).map((item) => item.text);
  return {
    ...basics,
    ...(voice ? { voice } : {}),
    ...(winners.length > 0 ? { winners } : {}),
  };
};
