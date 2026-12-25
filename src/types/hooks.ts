import type { CreatorContext } from './creator.js';

export const platforms = [
  'YouTube Shorts',
  'Instagram Reels',
  'TikTok',
] as const;

export type Platform = (typeof platforms)[number];

export const tones = ['Punchy', 'Clean', 'Controversial', 'Story'] as const;

export type Tone = (typeof tones)[number];

export const audiences = [
  'Everyone',
  'Beginners',
  'Creators',
  'Business',
  'Fitness',
  'Finance',
] as const;

export type Audience = (typeof audiences)[number];

export const intensities = ['Safe', 'Sharp', 'Aggressive'] as const;

export type Intensity = (typeof intensities)[number];

export const languages = ['English', 'Hinglish', 'Hindi'] as const;

export type HookLanguage = (typeof languages)[number];

export const hookWindows = [5, 8] as const;

export type HookWindow = (typeof hookWindows)[number];

export const modes = ['generate', 'roast', 'compare'] as const;

export type Mode = (typeof modes)[number];

/** A hook can be one word; a script needs enough to write ten hooks from. */
export const minHookLength = 3;
export const maxScriptLength = 3000;
export const minScriptLength: Record<Mode, number> = {
  generate: 20,
  roast: minHookLength,
  compare: minHookLength,
};

export type HookTimecode = '00:00–00:05' | '00:00–00:08';

export const hookWindowTimecodes: Record<HookWindow, HookTimecode> = {
  5: '00:00–00:05',
  8: '00:00–00:08',
};

export const hookFrameworks = [
  'CURIOSITY GAP',
  'BOLD CLAIM',
  'PATTERN INTERRUPT',
  'STORY OPEN',
  'CONTROVERSY',
  'STAT SHOCK',
  'DIRECT CALLOUT',
  'COLD OPEN',
  'QUESTION HOOK',
  'STAKES FIRST',
] as const;

export type HookFramework = (typeof hookFrameworks)[number];

export const rewriteDirections = [
  'Shorter',
  'More Emotional',
  'More Controversial',
  'Clearer',
  'Less Clickbait',
] as const;

export type RewriteDirection = (typeof rewriteDirections)[number];

export interface HookScores {
  curiosity: number;
  clarity: number;
  scroll_stop: number;
  platform_fit: number;
}

export interface HookResult {
  framework: HookFramework;
  text: string;
  why: string;
  timecode: HookTimecode;
  scores: HookScores;
  best_pick: boolean;
  /** Caption overlay for the first frame; optional for older history entries. */
  on_screen_text?: string;
  /** First-frame shot direction; optional for older history entries. */
  visual?: string;
  /** Numbers in the hook that are not in the creator's own text. */
  check_numbers?: string[];
  /** The creator changed the words, so the judgement is about older ones. */
  outdated?: boolean;
}

export interface RoastCritique {
  grade: string;
  bullets: string[];
  biggest_fix: string;
}

export interface GenerateHooksRequest {
  script: string;
  hookB?: string;
  platform: Platform;
  tone: Tone;
  audience: Audience;
  intensity: Intensity;
  language: HookLanguage;
  hookWindow: HookWindow;
  mode: Mode;
  /** Free-text niche such as "home cooking"; sharpens wording beyond the preset audience. */
  niche?: string;
  /** From the setup questions; sharpens hooks without changing the topic. */
  creator?: CreatorContext;
}

export interface CompareAnalysis {
  winner: 'A' | 'B';
  reason: string;
}

export interface CompareHooksResponse {
  winner: 'A' | 'B';
  confidence: number;
  summary: string;
  analysis: {
    clarity: CompareAnalysis;
    curiosity: CompareAnalysis;
    emotion: CompareAnalysis;
    retention: CompareAnalysis;
  };
  improvedHook: string;
}

export type GenerateHooksResponse =
  | {
      mode: 'generate';
      hooks: HookResult[];
    }
  | {
      mode: 'roast';
      hooks: HookResult[];
      roast: RoastCritique;
    }
  | {
      mode: 'compare';
      compare: CompareHooksResponse;
    };

/**
 * What to do with one hook: "rewrite" it in a direction or as the creator asks,
 * write a "fresh" one of the same kind, or "check" the creator's own wording.
 */
export const hookTasks = ['rewrite', 'fresh', 'check'] as const;
export type HookTask = (typeof hookTasks)[number];
export const maxInstructionLength = 200;

export interface RewriteHookRequest {
  /** Older clients leave it out and mean "rewrite". */
  task?: HookTask;
  hook: string;
  framework: HookFramework;
  direction?: RewriteDirection;
  /** The creator's own words for what to change, instead of a direction. */
  instruction?: string;
  /** The text the hook was written from. Needed for "fresh". */
  script?: string;
  language?: HookLanguage;
  platform: Platform;
  hookWindow: HookWindow;
  creator?: CreatorContext;
}

export interface RewriteHookResponse {
  text: string;
  why: string;
  scores: HookScores;
  on_screen_text?: string;
  visual?: string;
  check_numbers?: string[];
}

export interface ScriptOutlineBeat {
  label: string;
  duration_hint: string;
  description: string;
}

export interface ScriptOutline {
  hook_recap: string;
  beats: ScriptOutlineBeat[];
  cta_suggestion: string;
}

export interface ExpandHookRequest {
  hook: string;
  framework: string;
  platform: Platform;
  originalScript: string;
  tone: Tone;
  audience: Audience;
  /** Older clients omit it; the outline then follows the hook's language. */
  language?: HookLanguage;
  creator?: CreatorContext;
}

export interface ExpandHookResponse {
  outline: ScriptOutline;
}

export interface HistoryEntry extends GenerateHooksRequest {
  id: string;
  timestamp: number;
  hooks?: HookResult[];
  roast?: RoastCritique;
  compare?: CompareHooksResponse;
}

export const exportFormats = ['json', 'csv', 'txt', 'markdown'] as const;
export type ExportFormat = (typeof exportFormats)[number];

export type HookMetricKey =
  'curiosity' | 'clarity' | 'scroll_stop' | 'platform_fit';
