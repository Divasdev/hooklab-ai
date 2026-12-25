import type { HookLanguage, Platform } from './hooks.js';

/** The parts of a post that can be written again one at a time. */
export const postPieces = ['titles', 'caption', 'script', 'slides'] as const;
export type PostPiece = (typeof postPieces)[number];

export interface PostSlide {
  id: string;
  heading: string;
  text: string;
}

export interface CheckItem {
  id: string;
  text: string;
  /** Kept with the item, so ticks made on two devices both stay. */
  done: boolean;
}

/** Everything one platform needs. Its id is the platform: there is one of each. */
export interface PostVersion {
  id: Platform;
  /** For each piece the AI wrote, a mark of the words it was written from. */
  madeFrom: Partial<Record<PostPiece, string>>;
  /** The title that will be used. */
  title: string;
  /** Other titles to choose from. */
  titles: string[];
  caption: string;
  /** Without the "#". */
  tags: string[];
  /** The short script for this platform. */
  script: string;
  slides: PostSlide[];
  checklist: CheckItem[];
  posted: { day: string; url: string } | null;
  /** Figures the AI wrote that the script never said. */
  checkNumbers: string[];
}

/** What is saved while it is worked on. */
export interface PublishContent {
  title: string;
  language: HookLanguage;
  /** The pasted text, when there is no script. */
  transcript: string;
  /** One for each platform, once it is open; see utils/publishing. */
  versions: PostVersion[];
}

/** The post texts of one script or of one transcript. */
export interface PublishSet extends PublishContent {
  /** Made by the browser, so starting the same one twice makes one. */
  id: string;
  /** Null for a transcript. */
  scriptId: string | null;
  revision: number;
  createdAt: string;
  updatedAt: string;
}

/** A transcript in a list. */
export type TranscriptItem = Pick<
  PublishSet,
  'id' | 'title' | 'language' | 'updatedAt'
>;

/** What the texts belong to. A script has one set, found by the script. */
export type PostSource =
  { kind: 'script'; id: string } | { kind: 'transcript'; id: string };

/** What the AI writes for one platform. */
export interface PostDraft {
  platform: Platform;
  titles: string[];
  caption: string;
  tags: string[];
  script: string;
  slides: Array<Omit<PostSlide, 'id'>>;
  check_numbers?: string[];
}

/** One piece written again; only the fields of that piece are there. */
export type PieceDraft = Partial<
  Pick<PostDraft, 'titles' | 'caption' | 'tags' | 'script' | 'slides'>
> & { check_numbers?: string[] };

/** A hashtag ends at the first of these, in every app. */
export const notInTag = /[^\p{L}\p{M}\p{N}_]+/gu;

export const postLimits = {
  title: 120,
  transcript: 12_000,
  minTranscript: 40,
  /** Of a set, for reading. Each platform shows its own limit. */
  postTitle: 200,
  caption: 5000,
  titles: 5,
  tags: 15,
  tag: 60,
  script: 4000,
  /** Two devices adding slides at once can make more than a new one allows. */
  slides: 20,
  newSlides: 10,
  heading: 120,
  slideText: 400,
  checklist: 20,
  checkText: 200,
  url: 500,
  facts: 2000,
  instruction: 200,
} as const;
