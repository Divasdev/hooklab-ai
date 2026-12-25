import { CloudError } from '../services/cloud';
import type { ResultsStorage } from '../services/resultsService';
import { resultLimits, type PostedVideo } from '../types/results';
import { fromDay, toDay } from './dates';
import { createLocalStore } from './localStore';
import { applyChange, newVideo, noNumbers, parseVideo } from './results';
import { resultsStore, type PostedHook } from './workspace';

/**
 * Results kept in this browser: a guest's, and an account's until its owner
 * says they may be saved to the account.
 */
export const browserResultsStore = createLocalStore(
  'hooklab_posted_videos',
  (value): PostedVideo[] => {
    const seen = new Set<string>();
    return (Array.isArray(value) ? value : [])
      .flatMap((item) => parseVideo(item) ?? [])
      .filter(({ id }) => !seen.has(id) && seen.add(id))
      .slice(0, resultLimits.browser);
  },
  // A person's own, whichever workspace they have open.
  { everywhere: true },
);

/** Puts a list in this browser, or leaves what was there and says why. */
export const keepInBrowser = (
  change: (videos: PostedVideo[]) => PostedVideo[],
): void => {
  const before = browserResultsStore.get();
  const after = change(before);
  if (after.length > resultLimits.browser && after.length > before.length) {
    throw new CloudError(
      'full',
      `A browser keeps ${resultLimits.browser} posted videos, and this would make ${after.length}. Delete some old ones first.`,
    );
  }
  const longest = after.find(
    ({ numbers }) => numbers.length > resultLimits.days,
  );
  if (longest) {
    throw new CloudError(
      'full',
      `A browser keeps ${resultLimits.days} days of numbers for one video. "${longest.title}" has more, so delete some of them first.`,
    );
  }
  if (browserResultsStore.set(after)) return;
  browserResultsStore.set(before);
  throw new CloudError(
    'full',
    "This browser's storage is full, so that isn't saved. Delete something you no longer need first.",
  );
};

const later = <T>(work: () => T): Promise<T> =>
  new Promise((resolve) => resolve(work()));

export const browserResults: ResultsStorage = {
  list: () => later(() => browserResultsStore.get()),
  apply: (change) =>
    later(() => keepInBrowser((videos) => applyChange(videos, change))),
};

/** Adds the ones that aren't there yet, and says how many that were. */
export const addToBrowser = (videos: readonly PostedVideo[]): number => {
  const known = new Set(browserResultsStore.get().map(({ id }) => id));
  const fresh = videos.filter(({ id }) => !known.has(id));
  if (fresh.length > 0) keepInBrowser((current) => [...current, ...fresh]);
  return fresh.length;
};

// --- Ids that were dealt with -------------------------------------------------------

const createIdStore = (key: string) =>
  createLocalStore(
    key,
    (value): string[] =>
      (Array.isArray(value) ? value : [])
        .filter((id): id is string => typeof id === 'string')
        .slice(-2000),
    // Results are a person's own, whichever workspace they have open.
    { everywhere: true },
  );
const remember = (
  store: ReturnType<typeof createIdStore>,
  videos: ReadonlyArray<{ id: string }>,
): void => {
  store.set((ids) => [...new Set([...ids, ...videos.map(({ id }) => id)])]);
};

// --- The list of posted hooks from before ---------------------------------------------

/**
 * Which posted hooks of the old list were carried over. One that was deleted
 * afterwards must not come back. The old list itself is never changed.
 */
export const settledResultsStore = createIdStore('hooklab_results_settled');

/** Its views had no day, so they count for the day they are carried over. */
export const videoFromPosted = (
  { id, text, framework, platform, day, views, verdict }: PostedHook,
  today: string = toDay(),
): PostedVideo =>
  newVideo({
    id: `result:${id}`.slice(0, 80),
    title: text,
    hook: text,
    framework,
    platform,
    day,
    verdict: verdict ?? null,
    createdAt: fromDay(day).getTime(),
    numbers:
      views === undefined
        ? []
        : [
            {
              ...noNumbers,
              views,
              day: day > today ? day : today,
              source: 'typed',
            },
          ],
  });

/** Same browser, same owner: the old list simply shows up in the new one. */
export const carryOverResults = (): void => {
  const settled = new Set(settledResultsStore.get());
  const videos = resultsStore
    .get()
    .map((hook) => videoFromPosted(hook))
    .filter(({ id }) => !settled.has(id));
  if (videos.length === 0) return;
  try {
    addToBrowser(videos);
    remember(settledResultsStore, videos);
  } catch {
    // No room: it stays where it is and is tried again next time.
  }
};

// --- What an account has only in this browser ---------------------------------------------

/** Videos that went to the account, or stay here because the creator said so. */
export const movedResultsStore = createIdStore('hooklab_results_moved');

export const settleBrowserResults = (videos: readonly PostedVideo[]): void =>
  remember(movedResultsStore, videos);

export const findBrowserOnly = (): PostedVideo[] => {
  const moved = new Set(movedResultsStore.get());
  return browserResultsStore.get().filter(({ id }) => !moved.has(id));
};
