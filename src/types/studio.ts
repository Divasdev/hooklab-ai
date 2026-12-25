import type { AskContext, AskProposal } from './ask.js';
import type { CreatorContext, VoiceProfile } from './creator.js';
import type { HookLanguage, Platform } from './hooks.js';
import type { MeteredAction } from './plans.js';
import type { KitItem, ShotIdea } from './production.js';
import type { PieceDraft, PostDraft, PostPiece } from './publishing.js';
import type { FactCheck, SentSource } from './research.js';
import type { ReviewFinding, ReviewVideo } from './results.js';
import type {
  SceneDraft,
  SceneEdit,
  ScenePart,
  ScriptBrief,
  ScriptLength,
} from './scripts.js';

export const efforts = ['quick', 'medium', 'big'] as const;
export type Effort = (typeof efforts)[number];

/** What a planned video is for, so a week isn't seven of the same thing. */
export const purposes = ['reach', 'trust', 'connect', 'convert'] as const;
export type Purpose = (typeof purposes)[number];

export interface VideoIdea {
  /** Given where the idea is made. Older stored ideas get one when read. */
  id?: string;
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
  /** What the video is for, when the creator or the AI said so. */
  goal?: Purpose;
  /** Real details the creator typed in for this idea. */
  facts?: string;
  /** Ideas of one series share this name. */
  series?: string;
  /** The creator's own result it builds on: "…openings did well: 3 of 4". */
  because?: string;
  /** Set when the idea was made for something else than the profile says. */
  platform?: Platform;
  language?: HookLanguage;
}

export interface PlannedVideo extends VideoIdea {
  purpose: Purpose;
}

/** Where a set of ideas starts from. */
export const ideaStarts = ['today', 'question', 'idea', 'series'] as const;
export type IdeaStart = (typeof ideaStarts)[number];

/** What the creator asked for besides the text itself. */
export interface IdeaWishes {
  start?: IdeaStart;
  effort?: Effort;
  goal?: Purpose;
  /** For this one set, instead of what the profile says. */
  platform?: Platform;
  language?: HookLanguage;
}

export interface IdeasRequest extends IdeaWishes {
  action: 'ideas';
  creator: CreatorContext;
  /** A topic, a viewer's question or an idea, as `start` says. */
  focus?: string;
  /** Titles already seen, saved or dismissed. */
  avoid?: string[];
}

/** One new idea in place of another. */
export interface IdeaRequest extends IdeaWishes {
  action: 'idea';
  creator: CreatorContext;
  /** What the set was about. */
  focus?: string;
  /** The idea to replace: "another" is a different video, "angle" the same. */
  replace: Pick<VideoIdea, 'title' | 'angle'>;
  how: 'another' | 'angle';
  avoid?: string[];
}

export interface IdeaResponse {
  idea: VideoIdea;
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
  /** The project, script or topic the creator picked. Nothing without that. */
  context?: AskContext;
}

export interface AskResponse {
  reply: string;
  suggestions: string[];
  /** Set when the reply settles on a video that can go straight to hooks. */
  video_idea?: string;
  /** Statements in the reply that can be checked, and what backs each. */
  facts?: FactCheck[];
  /** One change to the creator's work. Nothing happens until they accept it. */
  proposal?: AskProposal;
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
  /** What the creator wants from the week. Empty or left out: a mix. */
  goals?: Purpose[];
  /** Minutes left to film all of them. */
  minutes?: number;
  /** Titles already planned for that week, for the new ones to go with. */
  planned?: string[];
  avoid?: string[];
}

export interface PlanResponse {
  theme: string;
  videos: PlannedVideo[];
}

/** The settings a script and each of its scenes are written with. */
export interface ScriptRequestSettings {
  creator?: CreatorContext;
  platform: Platform;
  language: HookLanguage;
  seconds: ScriptLength;
  brief: ScriptBrief;
}

export interface ScriptRequest extends ScriptRequestSettings {
  action: 'script';
}

export interface ScriptResponse {
  title: string;
  scenes: SceneDraft[];
}

export interface SceneRequest extends ScriptRequestSettings {
  action: 'scene';
  /** The whole script, so the scene still fits its neighbours. */
  scenes: Array<{
    part: ScenePart;
    spoken: string;
    onScreen: string;
    visual: string;
  }>;
  index: number;
  edit: SceneEdit;
  /** For edit "custom": what to change, in the creator's words. */
  instruction?: string;
}

export interface SceneResponse {
  scene: SceneDraft;
}

/** How to film a whole script with what the creator has. */
export interface ShotsRequest extends ScriptRequestSettings {
  action: 'shots';
  scenes: SceneRequest['scenes'];
  kit: KitItem[];
  limits: string;
}

export interface ShotsResponse {
  /** One for each scene, in the same order. */
  shots: ShotIdea[];
}

/** What post texts are written from. */
export interface PostRequestSource {
  creator?: CreatorContext;
  language: HookLanguage;
  from: 'script' | 'transcript';
  /** The words of the video. */
  words: string;
  /** Real details that aren't in the words. */
  facts?: string;
  /** What viewers are asked to do. */
  cta?: string;
}

/** Everything for each of these platforms at once. */
export interface PostsRequest extends PostRequestSource {
  action: 'posts';
  platforms: Platform[];
}

export interface PostsResponse {
  /** One for each platform, in the order asked for. */
  posts: PostDraft[];
}

/** One piece of one platform's post, written again. */
export interface PostRequest extends PostRequestSource {
  action: 'post';
  platform: Platform;
  piece: PostPiece;
  /** The text it replaces, so the new one is really different. */
  now?: string;
  /** What should be different, in the creator's words. */
  instruction?: string;
}

export interface PostResponse {
  post: PieceDraft;
}

/** Which statements of a script the creator's own sources back. */
export interface FactsRequest extends ScriptRequestSettings {
  action: 'facts';
  scenes: SceneRequest['scenes'];
  sources: SentSource[];
}

export interface FactsResponse {
  facts: FactCheck[];
}

/** Next steps from one week's review. */
export interface ReviewRequest {
  action: 'review';
  creator?: CreatorContext;
  language: HookLanguage;
  findings: ReviewFinding[];
  videos: ReviewVideo[];
}

export interface ReviewStep {
  text: string;
  /** Places in the list of videos that was sent. */
  videos: number[];
}

export interface ReviewResponse {
  steps: ReviewStep[];
}

export type StudioRequest =
  | IdeasRequest
  | IdeaRequest
  | AskRequest
  | VoiceRequest
  | PlanRequest
  | ScriptRequest
  | SceneRequest
  | ShotsRequest
  | PostsRequest
  | PostRequest
  | FactsRequest
  | ReviewRequest;

export const studioActions = [
  'ideas',
  'idea',
  'ask',
  'voice',
  'plan',
  'script',
  'scene',
  'shots',
  'posts',
  'post',
  'facts',
  'review',
] as const;
export type StudioAction = (typeof studioActions)[number];

/**
 * Which daily allowance each action uses. Replacing one idea, one scene or one
 * piece of a post, or planning the shots of a script, costs a rewrite. A full
 * script costs the same as an outline, and so do the texts for all platforms.
 * Checking the facts of a script costs a rewrite.
 */
export const studioAllowance: Record<StudioAction, MeteredAction> = {
  ideas: 'ideas',
  idea: 'rewrite',
  ask: 'ask',
  voice: 'voice',
  plan: 'plan',
  script: 'expand',
  scene: 'rewrite',
  shots: 'rewrite',
  posts: 'expand',
  post: 'rewrite',
  facts: 'rewrite',
  // Reads one week and answers in a few lines, like a question in Ask.
  review: 'ask',
};

export const studioLimits = {
  ideas: 6,
  focus: 300,
  theme: 160,
  facts: 1000,
  series: 120,
  avoid: 24,
  title: 120,
  chatTurns: 12,
  question: 1000,
  answer: 3000,
  minSamples: 3,
  maxSamples: 10,
  minSample: 40,
  sample: 2000,
  minVideos: 1,
  maxVideos: 7,
} as const;
