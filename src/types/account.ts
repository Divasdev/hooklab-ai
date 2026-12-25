import type { AudienceLevel, CreatorType, PersonalityTrait } from './creator';
import type { HookLanguage, HookWindow, Platform, Tone } from './hooks';
import type { ContentType } from './projects';

export const contentGoals = [
  'reach',
  'authority',
  'community',
  'leads',
  'products',
  'educate',
  'brand',
] as const;
export type ContentGoal = (typeof contentGoals)[number];

export interface AccountProfile {
  name: string;
  avatarPath: string | null;
  onboardingCompleted: boolean;
  onboardingStep: number;
}

/**
 * Creator DNA. Field names are the columns of creator_profiles, so the form,
 * the check and the table can't drift apart.
 */
export interface CreatorDna {
  creator_name: string;
  bio: string;
  creator_type: CreatorType | null;
  niche: string;
  sub_niches: string[];
  target_audience: string;
  audience_level: AudienceLevel | null;
  audience_interests: string[];
  audience_problems: string;
  preferred_platforms: Platform[];
  preferred_languages: HookLanguage[];
  preferred_hook_duration: HookWindow | null;
  content_pillars: string[];
  content_format: ContentType | null;
  preferred_tone: Tone | null;
  personality: PersonalityTrait[];
  writing_style: string;
  content_goals: ContentGoal[];
  common_phrases: string[];
  words_to_avoid: string[];
  example_content: { hooks: string[]; scripts: string[] };
}

export const emptyDna: CreatorDna = {
  creator_name: '',
  bio: '',
  creator_type: null,
  niche: '',
  sub_niches: [],
  target_audience: '',
  audience_level: null,
  audience_interests: [],
  audience_problems: '',
  preferred_platforms: [],
  preferred_languages: [],
  preferred_hook_duration: null,
  content_pillars: [],
  content_format: null,
  preferred_tone: null,
  personality: [],
  writing_style: '',
  content_goals: [],
  common_phrases: [],
  words_to_avoid: [],
  example_content: { hooks: [], scripts: [] },
};

export interface Preferences {
  theme: 'default' | 'night';
  /** Null follows Creator DNA. */
  platform: Platform | null;
  language: HookLanguage | null;
  hookWindow: HookWindow | null;
  saveHistory: boolean;
  /** Whether results are kept in the account. Null: nobody asked yet. */
  saveResults: boolean | null;
  /** Of the calendar. Null follows the device. */
  timeZone: string | null;
  /** False until something was changed, so a new account can take the device's theme. */
  touched: boolean;
}

export const lastOnboardingStep = 5;
