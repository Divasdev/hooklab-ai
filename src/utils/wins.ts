import { maxWinners, reasonLimits } from '../types/creator';
import type { PostedVideo } from '../types/results';
import { findWinners, findWins, outcomesOf } from './insights';
import { createLocalStore } from './localStore';

/**
 * What did well, as a request needs it. It is worked out again whenever results
 * are shown or changed (hooks/useResults), and kept so that a page can send it
 * at once. The records stay the original, so this isn't part of a backup.
 */
export interface KnownWins {
  /** First lines that worked, the clearest first. */
  hooks: string[];
  /** "“Question hook” openings did well: 3 of 4" */
  reasons: string[];
}

const texts = (value: unknown, count: number, max: number): string[] =>
  Array.isArray(value)
    ? value
        .filter((item): item is string => typeof item === 'string' && !!item)
        .map((item) => item.slice(0, max))
        .slice(0, count)
    : [];

export const winsStore = createLocalStore(
  'hooklab_wins',
  (value): KnownWins => {
    const record = (value ?? {}) as Record<string, unknown>;
    return {
      hooks: texts(record.hooks, maxWinners, 400),
      reasons: texts(record.reasons, reasonLimits.count, reasonLimits.length),
    };
  },
);

export const rememberWins = (videos: readonly PostedVideo[]): void => {
  const outcomes = outcomesOf(videos);
  const wins: KnownWins = {
    hooks: [
      ...new Set(
        findWinners(videos, outcomes).flatMap(({ hook }) => hook || []),
      ),
    ].slice(0, maxWinners),
    reasons: findWins(videos, outcomes)
      .map(({ reason }) => reason.slice(0, reasonLimits.length))
      .slice(0, reasonLimits.count),
  };
  if (JSON.stringify(wins) !== JSON.stringify(winsStore.get())) {
    winsStore.set(wins);
  }
};
