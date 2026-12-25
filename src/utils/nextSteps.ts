import { reviewLimits } from '../types/results';
import { createLocalStore } from './localStore';

/**
 * The next steps the AI phrased for a week, so opening the page again costs
 * nothing. Only the newest set, only in this browser, and not in a backup:
 * it can be asked for again from the same records.
 */
export interface NextSteps {
  /** The last day of the week they are for. */
  week: string;
  /** What they were made from. When that changed, they are old. */
  basis: string;
  steps: Array<{ text: string; videoIds: string[] }>;
}

export const nextStepsStore = createLocalStore(
  'hooklab_next_steps',
  (value): NextSteps | null => {
    const record = (value ?? {}) as Partial<Record<keyof NextSteps, unknown>>;
    if (
      typeof record.week !== 'string' ||
      typeof record.basis !== 'string' ||
      !Array.isArray(record.steps)
    ) {
      return null;
    }
    const steps = record.steps
      .flatMap((step: unknown) => {
        const { text, videoIds } = (step ?? {}) as Record<string, unknown>;
        return typeof text === 'string' && Array.isArray(videoIds)
          ? {
              text: text.slice(0, reviewLimits.step),
              videoIds: videoIds.filter(
                (id): id is string => typeof id === 'string',
              ),
            }
          : [];
      })
      .slice(0, reviewLimits.steps);
    return { week: record.week, basis: record.basis, steps };
  },
);

/** A short mark of a text, to see whether it changed. */
export const markOf = (text: string): string => {
  let mark = 5381;
  for (let at = 0; at < text.length; at += 1) {
    mark = ((mark * 33) ^ text.charCodeAt(at)) >>> 0;
  }
  return `${text.length}-${mark.toString(36)}`;
};
