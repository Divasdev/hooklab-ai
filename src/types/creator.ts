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

export const personalityTraits = [
  'educational',
  'funny',
  'professional',
  'conversational',
  'bold',
  'emotional',
  'sarcastic',
  'motivational',
  'storytelling',
  'direct',
] as const;
export type PersonalityTrait = (typeof personalityTraits)[number];

export const audienceLevels = [
  'beginner',
  'intermediate',
  'advanced',
  'mixed',
] as const;
export type AudienceLevel = (typeof audienceLevels)[number];

/**
 * The part of Creator DNA that helps the AI, in the creator's own words. Names,
 * email, bio and picture are not in it: a prompt doesn't need them.
 */
export interface DnaContext {
  topics?: string[];
  audience?: string;
  level?: AudienceLevel;
  interests?: string[];
  problems?: string;
  traits?: PersonalityTrait[];
  style?: string;
  phrases?: string[];
  avoid?: string[];
  /** Lines the creator likes, cut short. */
  examples?: string[];
}

export const dnaLimits = {
  topics: 14,
  topic: 60,
  audience: 200,
  problems: 400,
  style: 400,
  phrases: 8,
  avoid: 15,
  phrase: 60,
  examples: 5,
  example: 280,
} as const;

/** What the app knows about the creator, sent along with a request. */
export interface CreatorContext {
  profile: CreatorProfile;
  /** Only for people with an account who filled in Creator DNA. */
  dna?: DnaContext;
  /** Pro only; ignored by the server for free visitors. */
  voice?: VoiceProfile;
  /** Pro only: hooks this creator says performed best. */
  winners?: string[];
  /** Pro only: what did well in their own records, for ideas to build on. */
  reasons?: string[];
}

export const maxNicheLength = 60;
export const maxWinners = 5;
export const reasonLimits = { count: 5, length: 160 } as const;
