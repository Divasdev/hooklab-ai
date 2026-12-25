import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo } from 'react';

import { getAccountId } from '../lib/accountScope';
import { cloudKeys } from '../lib/queryClient';
import { cloudMessage } from '../services/cloud';
import { addToAccount, cloudResults } from '../services/resultsService';
import type { Platform } from '../types/hooks';
import type { PostedVideo, ResultsChange } from '../types/results';
import {
  browserResults,
  browserResultsStore,
  carryOverResults,
  findBrowserOnly,
  keepInBrowser,
  movedResultsStore,
  settleBrowserResults,
} from '../utils/browserResults';
import {
  applyChange,
  findPosted,
  newestFirst,
  newVideo,
  undoOf,
} from '../utils/results';
import { showToast } from '../utils/toast';
import { rememberWins } from '../utils/wins';
import {
  useAccountId,
  usePreferences,
  useSavePreferences,
  useTeamId,
} from './useAccountData';
import { useListChange } from './useListChange';
import { useLocalStore } from './useLocalStore';

const nothing: PostedVideo[] = [];

export interface Results {
  /** The newest first. */
  videos: PostedVideo[];
  /** True until it is known where they are, and they have arrived. */
  loading: boolean;
  error: string | null;
  retry: () => void;
  /** Says what went wrong itself. False means nothing was changed. */
  apply: (change: ResultsChange) => Promise<boolean>;
  /** The same, with a message and a way back when it is done. */
  applyWithUndo: (change: ResultsChange, message: string) => Promise<boolean>;
  /** Marks a hook as posted today, or takes that back. */
  togglePosted: (hook: {
    text: string;
    framework: string;
    platform: Platform;
  }) => boolean;
}

/**
 * Posted videos and their numbers, of whoever is using the app. They are a
 * person's own: with a team open there are none, and none of them reach its AI.
 */
export function useResults(isWanted = true): Results {
  const userId = useAccountId();
  const isPersonal = useTeamId() === null;
  const client = useQueryClient();
  const preferences = usePreferences();
  const inAccount = Boolean(userId) && preferences.data?.saveResults === true;
  const changeList = useListChange<PostedVideo>(cloudKeys.results);
  const inBrowser = useLocalStore(browserResultsStore);
  const { data, error, refetch } = useQuery({
    queryKey: cloudKeys.results(userId),
    queryFn: cloudResults.list,
    enabled: isWanted && inAccount && isPersonal,
  });

  useEffect(carryOverResults, [userId]);

  const own = inAccount ? data : inBrowser;
  const stored = isPersonal ? own : nothing;
  const isKnown = !userId || preferences.data !== undefined;
  useEffect(() => {
    if (isKnown && isPersonal && stored) rememberWins(stored);
  }, [isKnown, isPersonal, stored]);

  const latest = useCallback(
    (): PostedVideo[] =>
      inAccount
        ? (client.getQueryData<PostedVideo[]>(cloudKeys.results(userId)) ?? [])
        : browserResultsStore.get(),
    [client, inAccount, userId],
  );

  const run = useCallback(
    async (change: ResultsChange, back: ResultsChange): Promise<boolean> => {
      try {
        // A browser's list is the store itself, so nothing to show early.
        await (inAccount
          ? changeList(
              (videos) => applyChange(videos, change),
              (videos) => applyChange(videos, back),
              () => cloudResults.apply(change),
            )
          : browserResults.apply(change));
        return true;
      } catch (problem) {
        // The person may have signed out meanwhile; nothing to say then.
        if ((getAccountId() ?? '') === userId) {
          showToast(cloudMessage(problem), {
            tone: 'problem',
            action: { label: 'Try again', run: () => void run(change, back) },
          });
        }
        return false;
      }
    },
    [changeList, inAccount, userId],
  );

  const apply = useCallback(
    (change: ResultsChange) => run(change, undoOf(latest(), change)),
    [latest, run],
  );

  const applyWithUndo = useCallback(
    async (change: ResultsChange, message: string): Promise<boolean> => {
      const back = undoOf(latest(), change);
      const done = await run(change, back);
      if (done) {
        showToast(message, {
          action: { label: 'Undo', run: () => void run(back, change) },
        });
      }
      return done;
    },
    [latest, run],
  );

  const togglePosted = useCallback<Results['togglePosted']>(
    ({ text, framework, platform }) => {
      const known = findPosted(latest(), text, platform);
      if (known) {
        // Its numbers go with it, so there has to be a way back.
        void applyWithUndo({ remove: [known.id] }, 'Taken off your results.');
      } else {
        void apply({
          put: [newVideo({ title: text, hook: text, framework, platform })],
        });
      }
      return !known;
    },
    [apply, applyWithUndo, latest],
  );

  const videos = useMemo(() => newestFirst(stored ?? []), [stored]);
  const problem = preferences.data ? error : preferences.error;
  const { refetch: refetchPreferences } = preferences;
  return useMemo(
    () => ({
      videos: isKnown ? videos : [],
      loading: !isKnown || !stored,
      error: userId && problem && !data ? cloudMessage(problem) : null,
      retry: () => void (isKnown ? refetch() : refetchPreferences()),
      apply,
      applyWithUndo,
      togglePosted,
    }),
    [
      isKnown,
      videos,
      stored,
      userId,
      problem,
      data,
      refetch,
      refetchPreferences,
      apply,
      applyWithUndo,
      togglePosted,
    ],
  );
}

export interface ResultsPlace {
  /** Null for a guest, and until the account's answer is known. */
  inAccount: boolean | null;
  /** The creator was never asked. */
  isOpen: boolean;
  /** Videos of this account that only this browser has. */
  browserOnly: PostedVideo[];
  /** These throw when they fail; nothing is lost and they can be repeated. */
  moveToAccount: () => Promise<void>;
  moveToBrowser: () => Promise<void>;
  /** "Only in this browser" is an answer too. */
  stayInBrowser: () => Promise<void>;
  /** For videos of an account that already keeps its results. */
  leaveBrowserOnly: () => void;
}

/** Where an account's results are kept. Its owner decides, and can go back. */
export function useResultsPlace(): ResultsPlace {
  const userId = useAccountId();
  const client = useQueryClient();
  const saved = usePreferences().data?.saveResults;
  const { mutateAsync } = useSavePreferences();
  useLocalStore(browserResultsStore);
  useLocalStore(movedResultsStore);
  const key = cloudKeys.results(userId);

  /** An answer for one account must not go on for the next one. */
  const isMine = (): boolean => (getAccountId() ?? '') === userId;

  return {
    inAccount: userId && saved !== undefined ? saved === true : null,
    isOpen: Boolean(userId) && saved === null,
    browserOnly: saved === true ? findBrowserOnly() : [],
    moveToAccount: async () => {
      // Copied first, so a failure leaves everything as it was.
      const videos =
        saved === true ? findBrowserOnly() : browserResultsStore.get();
      await addToAccount(videos);
      if (!isMine()) return;
      if (saved !== true) await mutateAsync({ saveResults: true });
      if (!isMine()) return;
      settleBrowserResults(videos);
      await client.invalidateQueries({ queryKey: key });
    },
    moveToBrowser: async () => {
      const videos = await cloudResults.list();
      if (!isMine()) return;
      keepInBrowser(() => videos);
      movedResultsStore.set([]);
      await mutateAsync({ saveResults: false });
      await cloudResults.apply({ remove: videos.map(({ id }) => id) });
      if (isMine()) client.removeQueries({ queryKey: key });
    },
    stayInBrowser: async () => {
      await mutateAsync({ saveResults: false });
    },
    leaveBrowserOnly: () => settleBrowserResults(findBrowserOnly()),
  };
}
