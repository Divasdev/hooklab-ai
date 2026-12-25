import type { Platform } from './hooks.js';
import type { Purpose } from './studio.js';

/** What the creator says about a video, with or without numbers. */
export const verdicts = ['worked', 'average', 'flopped'] as const;
export type Verdict = (typeof verdicts)[number];

export const metrics = [
  'views',
  'likes',
  'comments',
  'shares',
  'saves',
  'followers',
  'watchSeconds',
  'watchedPercent',
] as const;
export type Metric = (typeof metrics)[number];

/** Null is a number nobody knows. It is never read as zero. */
export type Numbers = Record<Metric, number | null>;

/** What a platform showed for one video on one day, counted since posting. */
export interface DayNumbers extends Numbers {
  day: string;
  source: 'typed' | 'file';
}

export interface PostedVideo {
  /** Made by the browser, so adding the same video twice makes one. */
  id: string;
  title: string;
  platform: Platform;
  /** The day it went online. */
  day: string;
  /** Where it can be watched, or "". */
  url: string;
  /** The first line exactly as it was said. */
  hook: string;
  framework: string;
  purpose: Purpose | null;
  /** How long the video is. */
  seconds: number | null;
  verdict: Verdict | null;
  projectId: string | null;
  scriptId: string | null;
  /** The planned video in the calendar it came from. */
  entryId: string | null;
  createdAt: number;
  /** One for each day somebody looked, oldest first. */
  numbers: DayNumbers[];
}

export type VideoFields = Omit<PostedVideo, 'id' | 'createdAt' | 'numbers'>;
export type VideoChange = Partial<VideoFields>;

/**
 * Everything that can happen to results is one of these, so a change can be
 * shown, stored, tried again and taken back in the same way.
 */
export interface ResultsChange {
  /** Whole videos with their numbers, new or in place of the same one. */
  put?: PostedVideo[];
  /** Only these fields, so two devices can change different ones. */
  edit?: Array<{ id: string; fields: VideoChange }>;
  /** Each in place of the numbers of that video and day. */
  numbers?: Array<{ videoId: string; numbers: DayNumbers }>;
  dropNumbers?: Array<{ videoId: string; day: string }>;
  remove?: string[];
}

export const resultLimits = {
  title: 200,
  url: 500,
  hook: 400,
  framework: 80,
  /** Twelve hours, the longest video YouTube takes. */
  seconds: 43_200,
  count: 1_000_000_000_000,
  followers: 1_000_000_000,
  percent: 1000,
  /** In an account, and in one browser. */
  account: 3000,
  browser: 500,
  /** Days with numbers for one video in a browser. */
  days: 120,
} as const;

/** The review of one week, for the AI to turn into next steps. */
export interface ReviewVideo {
  title: string;
  /** Everything known about it, as one line of text. */
  facts: string;
}
export interface ReviewFinding {
  text: string;
  /** Places in the list of videos. */
  videos: number[];
}

export const reviewLimits = {
  findings: 12,
  finding: 400,
  videos: 24,
  title: 120,
  facts: 400,
  steps: 4,
  step: 300,
} as const;
