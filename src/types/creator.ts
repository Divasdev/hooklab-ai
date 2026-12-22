import type { HookLanguage, Platform } from './hooks.js';

export const creatorTypes = [
  'travel',
  'food',
  'fitness',
  'education',
  'finance',
  'tech',
  'beauty',
  'gaming',
  'comedy',
  'family',
  'business',
  'lifestyle',
  'other',
] as const;

export type CreatorType = (typeof creatorTypes)[number];

export const creatorGoals = ['start', 'grow', 'trust', 'earn'] as const;

export type CreatorGoal = (typeof creatorGoals)[number];

/** Answers from the setup questions. Kept in the browser, sent with requests. */
export interface CreatorProfile {
  type: CreatorType;
  /** Free text such as "budget Himachal trips". Required when type is "other". */
  niche: string;
  platform: Platform;
  language: HookLanguage;
  goal: CreatorGoal;
}

/** How a creator writes, learned from their own past scripts (Pro). */
export interface VoiceProfile {
  summary: string;
  traits: string[];
  avoid: string[];
  phrases: string[];
  /** A short line written in this voice, so the creator can judge the match. */
  sample: string;
}

/** What the app knows about the creator, sent along with a request. */
export interface CreatorContext {
  profile: CreatorProfile;
  /** Pro only; ignored by the server for free visitors. */
  voice?: VoiceProfile;
  /** Pro only: hooks this creator says performed best. */
  winners?: string[];
}

export const maxNicheLength = 60;
export const maxWinners = 5;
