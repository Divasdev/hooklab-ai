import type { ContentGoal, CreatorDna, Preferences } from '../types/account';
import {
  creatorTypes,
  dnaLimits,
  personalityTraits,
  audienceLevels,
  type CreatorGoal,
  type CreatorProfile,
  type DnaContext,
} from '../types/creator';
import {
  hookWindows,
  languages,
  platforms,
  tones,
  type HookLanguage,
  type HookWindow,
  type Platform,
  type Tone,
} from '../types/hooks';
import { createLocalStore } from './localStore';

/** Creator DNA has seven goals; the prompts know four kinds of advice. */
const goalFor: Record<ContentGoal, CreatorGoal> = {
  reach: 'grow',
  brand: 'grow',
  authority: 'trust',
  community: 'trust',
  educate: 'trust',
  leads: 'earn',
  products: 'earn',
};

/** The short profile that ideas, Ask and the weekly plan are written for. */
export const toCreatorProfile = (
  dna: CreatorDna,
  preferences: Pick<Preferences, 'platform' | 'language'>,
): CreatorProfile | null => {
  const { creator_type: type, niche } = dna;
  if (!type || (type === 'other' && !niche.trim())) return null;
  return {
    type,
    niche: niche.trim(),
    platform:
      preferences.platform ?? dna.preferred_platforms[0] ?? 'Instagram Reels',
    language: preferences.language ?? dna.preferred_languages[0] ?? 'English',
    goal: dna.content_goals[0] ? goalFor[dna.content_goals[0]] : 'grow',
  };
};

const cut = (value: string, max: number): string => value.trim().slice(0, max);
const some = <T>(items: T[]): T[] | undefined =>
  items.length > 0 ? items : undefined;

/** What a request says about the creator. Empty answers are left out. */
export const toDnaContext = (dna: CreatorDna): DnaContext | null => {
  const context: DnaContext = {
    topics: some([...dna.sub_niches, ...dna.content_pillars]),
    audience: dna.target_audience.trim() || undefined,
    level: dna.audience_level ?? undefined,
    interests: some(dna.audience_interests),
    problems: dna.audience_problems.trim() || undefined,
    traits: some(dna.personality),
    style: dna.writing_style.trim() || undefined,
    phrases: some(dna.common_phrases),
    avoid: some(dna.words_to_avoid),
    examples: some(
      [...dna.example_content.hooks, ...dna.example_content.scripts]
        .map((text) => cut(text, dnaLimits.example))
        .filter(Boolean)
        .slice(0, dnaLimits.examples),
    ),
  };
  const filled = Object.fromEntries(
    Object.entries(context).filter(([, value]) => value !== undefined),
  ) as DnaContext;
  return Object.keys(filled).length > 0 ? filled : null;
};

export interface StudioDefaults {
  platform: Platform;
  language: HookLanguage;
  hookWindow: HookWindow;
  tone: Tone;
}

/** Settings beat Creator DNA; what neither says is left to the app. */
export const studioDefaults = (
  dna: CreatorDna,
  preferences: Pick<Preferences, 'platform' | 'language' | 'hookWindow'>,
): Partial<StudioDefaults> => {
  const defaults = {
    platform: preferences.platform ?? dna.preferred_platforms[0],
    language: preferences.language ?? dna.preferred_languages[0],
    hookWindow:
      preferences.hookWindow ?? dna.preferred_hook_duration ?? undefined,
    tone: dna.preferred_tone ?? undefined,
  };
  return Object.fromEntries(
    Object.entries(defaults).filter(([, value]) => value !== undefined),
  );
};

const oneOf = <T>(allowed: readonly T[], value: unknown): T | undefined =>
  allowed.find((item) => item === value);
const texts = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];

/**
 * This account's answers as the studio needs them, kept next to its other
 * browser data so the pages can read them at once. The database row stays the
 * original; hooks/useAccountSync refreshes these from it.
 */
export const defaultsStore = createLocalStore(
  'hooklab_studio_defaults',
  (value): Partial<StudioDefaults> | null => {
    if (typeof value !== 'object' || value === null) return null;
    const record = value as Record<string, unknown>;
    return JSON.parse(
      JSON.stringify({
        platform: oneOf(platforms, record.platform),
        language: oneOf(languages, record.language),
        hookWindow: oneOf(hookWindows, record.hookWindow),
        tone: oneOf(tones, record.tone),
      }),
    ) as Partial<StudioDefaults>;
  },
);

export const dnaStore = createLocalStore(
  'hooklab_dna',
  (value): DnaContext | null => {
    if (typeof value !== 'object' || value === null) return null;
    const { level, traits, audience, problems, style, ...lists } =
      value as Record<string, unknown>;
    const text = (item: unknown) =>
      typeof item === 'string' && item ? item : undefined;
    return JSON.parse(
      JSON.stringify({
        topics: some(texts(lists.topics)),
        audience: text(audience),
        level: oneOf(audienceLevels, level),
        interests: some(texts(lists.interests)),
        problems: text(problems),
        traits: some(
          personalityTraits.filter((trait) => texts(traits).includes(trait)),
        ),
        style: text(style),
        phrases: some(texts(lists.phrases)),
        avoid: some(texts(lists.avoid)),
        examples: some(texts(lists.examples)),
      }),
    ) as DnaContext;
  },
);

/** The parts of Creator DNA and whether each says anything yet. */
export const dnaSections = [
  {
    id: 'identity',
    label: 'What you make',
    done: (dna: CreatorDna) =>
      Boolean(dna.creator_name.trim()) &&
      creatorTypes.includes(dna.creator_type as never) &&
      (dna.creator_type !== 'other' || Boolean(dna.niche.trim())),
  },
  {
    id: 'audience',
    label: 'Who watches',
    done: (dna: CreatorDna) => Boolean(dna.target_audience.trim()),
  },
  {
    id: 'content',
    label: 'Where and how you post',
    done: (dna: CreatorDna) =>
      dna.preferred_platforms.length > 0 && dna.preferred_languages.length > 0,
  },
  {
    id: 'voice',
    label: 'How you sound',
    done: (dna: CreatorDna) =>
      dna.personality.length > 0 || Boolean(dna.writing_style.trim()),
  },
  {
    id: 'goals',
    label: 'What you want',
    done: (dna: CreatorDna) => dna.content_goals.length > 0,
  },
  {
    id: 'examples',
    label: 'Examples of your words',
    done: (dna: CreatorDna) =>
      dna.example_content.hooks.length > 0 ||
      dna.example_content.scripts.length > 0 ||
      dna.common_phrases.length > 0 ||
      dna.words_to_avoid.length > 0,
  },
] as const;

export const dnaCompletion = (
  dna: CreatorDna,
): { percent: number; missing: Array<(typeof dnaSections)[number]> } => {
  const missing = dnaSections.filter((section) => !section.done(dna));
  return {
    percent: Math.round(
      ((dnaSections.length - missing.length) / dnaSections.length) * 100,
    ),
    missing,
  };
};
