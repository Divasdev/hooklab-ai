import type { HookLanguage, Platform, Tone } from './hooks.js';
import type { ContentType } from './projects.js';
import type { Purpose } from './studio.js';

/** How long the finished video should be, in seconds. */
export const scriptLengths = [15, 30, 45, 60, 90] as const;
export type ScriptLength = (typeof scriptLengths)[number];

export const sceneParts = ['opening', 'body', 'payoff', 'cta'] as const;
export type ScenePart = (typeof sceneParts)[number];

/** One moment of the video. Its id stays the same when it moves or changes. */
export interface Scene {
  id: string;
  part: ScenePart;
  spoken: string;
  onScreen: string;
  visual: string;
  /** Seconds in this scene without talking, on top of the spoken words. */
  hold: number;
  /** A real detail only the creator can add; the text has ___ for it. */
  fillIn?: string;
  /** Figures the AI wrote that the creator never gave. */
  checkNumbers?: string[];
}

/** What a script is written from. */
export interface ScriptBrief {
  idea: string;
  /** Real details, prices and results the script may rely on. */
  facts: string;
  /** The opening line, word for word. Empty lets the script find its own. */
  hook: string;
  tone: Tone;
  format: ContentType;
  audience: string;
  goal: Purpose;
  cta: string;
  /** The project's final hook the creator chose not to switch to. */
  keptHook?: string;
}

export const scriptStatuses = ['draft', 'approved'] as const;
export type ScriptStatus = (typeof scriptStatuses)[number];

export interface Script {
  id: string;
  /** Given by the browser before the first save, so saving twice makes one. */
  clientId: string;
  projectId: string | null;
  title: string;
  platform: Platform;
  language: HookLanguage;
  seconds: ScriptLength;
  status: ScriptStatus;
  brief: ScriptBrief;
  scenes: Scene[];
  /** Goes up with every save; see utils/scriptSession. */
  revision: number;
  createdAt: string;
  updatedAt: string;
  /** Set when it belongs to a team. */
  teamId?: string;
  /** Names its words, so an approval can say which ones it was about. */
  textHash?: string;
}

/** The part of a script a creator can change, and an earlier version keeps. */
export type ScriptContent = Pick<
  Script,
  'title' | 'platform' | 'language' | 'seconds' | 'status' | 'brief' | 'scenes'
>;
export type NewScript = ScriptContent & Pick<Script, 'clientId' | 'projectId'>;

/** What was about to replace this version when it was kept. */
export const versionReasons = [
  'manual',
  'ai_script',
  'ai_scene',
  'hook',
  'restore',
  'conflict',
] as const;
export type VersionReason = (typeof versionReasons)[number];

export interface ScriptVersion {
  id: string;
  reason: VersionReason;
  content: ScriptContent;
  createdAt: string;
}

export const sceneEdits = [
  'shorten',
  'clarify',
  'conversational',
  'custom',
] as const;
export type SceneEdit = (typeof sceneEdits)[number];

/** What the AI writes for one scene. */
export interface SceneDraft {
  part: ScenePart;
  spoken: string;
  on_screen_text: string;
  visual: string;
  fill_in?: string;
  check_numbers?: string[];
}

export const scriptLimits = {
  title: 120,
  idea: 3000,
  facts: 2000,
  hook: 600,
  audience: 200,
  cta: 200,
  scenes: 30,
  spoken: 1500,
  onScreen: 200,
  visual: 500,
  hold: 30,
  instruction: 200,
} as const;
