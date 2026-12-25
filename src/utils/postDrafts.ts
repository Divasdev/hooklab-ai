import { getWorkspaceId, onAccountChange } from '../lib/accountScope';
import { errorMessage } from '../services/api';
import { platforms } from '../types/hooks';
import {
  postLimits,
  postPieces,
  type PieceDraft,
  type PostPiece,
} from '../types/publishing';
import { createId, createLocalStore } from './localStore';
import { hasPiece, versionOf, type WaitingDraft } from './publishing';
import type { PublishContent } from '../types/publishing';
import { isRecord } from './scripts';

/**
 * Texts the AI wrote, on their way to the creator. A reply is kept here first:
 * it may come back while another script is open, or after a reload, and it may
 * only replace the creator's own words once they said so.
 */

const texts = (value: unknown, count: number, max: number): string[] =>
  (Array.isArray(value) ? value : [])
    .filter((item): item is string => typeof item === 'string')
    .slice(0, count)
    .map((item) => item.slice(0, max));

const parsePieceDraft = (
  piece: PostPiece,
  value: unknown,
): PieceDraft | null => {
  if (!isRecord(value)) return null;
  const { caption, script } = value;
  const numbers = texts(value.check_numbers, 10, 40);
  const titles = texts(value.titles, postLimits.titles, postLimits.postTitle);
  const slides = (Array.isArray(value.slides) ? value.slides : [])
    .filter(isRecord)
    .slice(0, postLimits.newSlides)
    .map((slide) => ({
      heading: texts([slide.heading], 1, postLimits.heading)[0] ?? '',
      text: texts([slide.text], 1, postLimits.slideText)[0] ?? '',
    }));
  const draft: PieceDraft | null =
    piece === 'titles'
      ? titles.length > 0
        ? { titles }
        : null
      : piece === 'slides'
        ? slides.length > 0
          ? { slides }
          : null
        : piece === 'caption'
          ? typeof caption === 'string'
            ? {
                caption: caption.slice(0, postLimits.caption),
                tags: texts(value.tags, postLimits.tags, postLimits.tag),
              }
            : null
          : typeof script === 'string'
            ? { script: script.slice(0, postLimits.script) }
            : null;
  return draft && numbers.length > 0
    ? { ...draft, check_numbers: numbers }
    : draft;
};

const waitingLimit = 48;

export const postDraftsStore = createLocalStore(
  'hooklab_post_drafts',
  (value): WaitingDraft[] =>
    (Array.isArray(value) ? value : [])
      .flatMap((item): WaitingDraft[] => {
        if (!isRecord(item)) return [];
        const { id, source, madeFrom } = item;
        const platform = platforms.find((name) => name === item.platform);
        const piece = postPieces.find((name) => name === item.piece);
        const draft = piece ? parsePieceDraft(piece, item.draft) : null;
        return typeof id === 'string' &&
          typeof source === 'string' &&
          typeof madeFrom === 'string' &&
          platform &&
          piece &&
          draft
          ? [{ id, source, platform, piece, madeFrom, draft }]
          : [];
      })
      .slice(0, waitingLimit),
);

export type NewDraft = Omit<WaitingDraft, 'id'>;

const placeOf = ({ source, platform, piece }: NewDraft): string =>
  [source, platform, piece].join('|');

/** The newest text for a place takes over from one that still waited there. */
export const keepDrafts = (drafts: NewDraft[]): void => {
  const places = new Set(drafts.map(placeOf));
  postDraftsStore.set((waiting) =>
    [
      ...drafts.map((draft) => ({ id: createId(), ...draft })),
      ...waiting.filter((draft) => !places.has(placeOf(draft))),
    ].slice(0, waitingLimit),
  );
};

export const dropDrafts = (ids: string[]): void => {
  postDraftsStore.set((waiting) =>
    waiting.filter(({ id }) => !ids.includes(id)),
  );
};

/** Nothing was written there yet, so nothing has to be asked either. */
export const isWelcome = (
  content: PublishContent,
  { platform, piece }: WaitingDraft,
): boolean => {
  const version = versionOf(content, platform);
  return !version || !hasPiece(version, piece);
};

// --- What is being written now ----------------------------------------------------

export type PostJob =
  { state: 'asking' } | { state: 'failed'; message: string };

let jobs: ReadonlyMap<string, PostJob> = new Map();
const listeners = new Set<() => void>();
const setJob = (key: string, job: PostJob | null): void => {
  const next = new Map(jobs);
  if (job) next.set(key, job);
  else next.delete(key);
  jobs = next;
  listeners.forEach((listener) => listener());
};
onAccountChange(() => {
  jobs = new Map();
  listeners.forEach((listener) => listener());
});

/** Outlives the page, so coming back shows that a text is on its way. */
export const postJobs = {
  get: () => jobs,
  subscribe: (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  dismiss: (key: string): void => setJob(key, null),
};

/**
 * Asks once at a time for each key. "dropped": it wasn't asked, or somebody else
 * uses the app now and the reply was never meant for them.
 */
export const runPostJob = async (
  key: string,
  write: () => Promise<NewDraft[]>,
): Promise<'written' | 'failed' | 'dropped'> => {
  if (jobs.get(key)?.state === 'asking') return 'dropped';
  const owner = getWorkspaceId();
  setJob(key, { state: 'asking' });
  try {
    const drafts = await write();
    if (getWorkspaceId() !== owner) return 'dropped';
    keepDrafts(drafts);
    setJob(key, null);
    return 'written';
  } catch (error) {
    if (getWorkspaceId() !== owner) return 'dropped';
    setJob(key, { state: 'failed', message: errorMessage(error) });
    return 'failed';
  }
};
