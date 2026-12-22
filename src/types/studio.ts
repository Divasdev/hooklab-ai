import type { CreatorContext, VoiceProfile } from './creator.js';

export const efforts = ['quick', 'medium', 'big'] as const;
export type Effort = (typeof efforts)[number];

/** What a planned video is for, so a week isn't seven of the same thing. */
export const purposes = ['reach', 'trust', 'connect', 'convert'] as const;
export type Purpose = (typeof purposes)[number];

export interface VideoIdea {
  title: string;
  /** What makes this video worth watching, in one or two sentences. */
  angle: string;
  format: string;
  /** A first draft of the opening line. */
  hook: string;
  shots: string[];
  effort: Effort;
  /** The real detail only the creator can add, such as a price they paid. */
  fill_in?: string;
  /** Numbers in the hook that the creator never gave us. */
  check_numbers?: string[];
}

export interface PlannedVideo extends VideoIdea {
  purpose: Purpose;
}

export interface IdeasRequest {
  action: 'ideas';
  creator: CreatorContext;
  /** Something specific to today, e.g. "I'm in Jaipur until Sunday". */
  focus?: string;
  /** Titles already seen or dismissed. */
  avoid?: string[];
}

export interface IdeasResponse {
  ideas: VideoIdea[];
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

export interface AskRequest {
  action: 'ask';
  creator: CreatorContext;
  messages: ChatMessage[];
}

export interface AskResponse {
  reply: string;
  suggestions: string[];
  /** Set when the reply settles on a video that can go straight to hooks. */
  video_idea?: string;
}

export interface VoiceRequest {
  action: 'voice';
  creator: CreatorContext;
  samples: string[];
}

export interface VoiceResponse {
  voice: VoiceProfile;
}

export interface PlanRequest {
  action: 'plan';
  creator: CreatorContext;
  videos: number;
  theme?: string;
  avoid?: string[];
}

export interface PlanResponse {
  theme: string;
  videos: PlannedVideo[];
}

export type StudioRequest =
  IdeasRequest | AskRequest | VoiceRequest | PlanRequest;

export const studioActions = ['ideas', 'ask', 'voice', 'plan'] as const;
export type StudioAction = (typeof studioActions)[number];

export const studioLimits = {
  ideas: 6,
  focus: 160,
  avoid: 24,
  title: 120,
  chatTurns: 12,
  question: 1000,
  answer: 3000,
  minSamples: 3,
  maxSamples: 10,
  minSample: 40,
  sample: 2000,
  minVideos: 3,
  maxVideos: 7,
} as const;
