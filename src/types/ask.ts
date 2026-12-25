import type { HookLanguage, Platform } from './hooks.js';
import type { SentSource } from './research.js';
import type { SceneDraft, ScenePart, ScriptLength } from './scripts.js';
import type { VideoIdea } from './studio.js';

/**
 * What the creator lets Ask see: one project, one script or one topic, picked by
 * them. The page lists what is in here before anything is sent.
 */
export const askSubjects = ['project', 'script', 'topic'] as const;
export type AskSubject = (typeof askSubjects)[number];

export interface AskScript {
  id: string;
  title: string;
  platform: Platform;
  language: HookLanguage;
  seconds: ScriptLength;
  /** Real details the creator typed in for this script. */
  facts: string;
  scenes: Array<{
    id: string;
    part: ScenePart;
    spoken: string;
    onScreen: string;
    visual: string;
  }>;
}

export interface AskCalendar {
  /** The day it is for the creator, "2026-12-26". */
  today: string;
  /** Planned videos of this project or script. Only these can be moved. */
  entries: Array<{
    id: string;
    title: string;
    day: string | null;
    time: string | null;
  }>;
  /** Days that already have another video. No titles. */
  busy: string[];
}

export interface AskContext {
  about: AskSubject;
  title: string;
  idea: string;
  notes: string;
  /** The opening line that was chosen, if any. */
  hook: string;
  script: AskScript | null;
  calendar: AskCalendar | null;
  sources: SentSource[];
}

/**
 * One change the AI suggests. Ids are only ever ones the app sent along, and the
 * app looks them up again before it shows or does anything.
 */
export type AskProposal = {
  /** Why, in one sentence. */
  why: string;
} & (
  | { kind: 'idea'; idea: VideoIdea }
  | { kind: 'scene'; scriptId: string; sceneId: string; draft: SceneDraft }
  | {
      kind: 'plan';
      title: string;
      day: string;
      time: string | null;
    }
  | { kind: 'move'; entryId: string; day: string; time: string | null }
);

export const askLimits = {
  title: 120,
  idea: 3000,
  notes: 2000,
  hook: 600,
  facts: 2000,
  entries: 12,
  busy: 60,
  why: 240,
  /** How far ahead a video can be planned from a chat. */
  daysAhead: 180,
} as const;
