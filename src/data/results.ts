import type { Metric, Verdict } from '../types/results';

export const verdictLabels: Record<Verdict, string> = {
  worked: 'Worked',
  average: 'Average',
  flopped: "Didn't work",
};

export const metricLabels: Record<Metric, string> = {
  views: 'Views',
  likes: 'Likes',
  comments: 'Comments',
  shares: 'Shares',
  saves: 'Saves',
  followers: 'Followers gained',
  watchSeconds: 'Average watch time',
  watchedPercent: 'Percentage watched',
};

/** What to type, for the two that aren't plain counts. */
export const metricHints: Partial<Record<Metric, string>> = {
  watchSeconds: 'In seconds, or 0:23',
  watchedPercent: 'Such as 71.5',
};
