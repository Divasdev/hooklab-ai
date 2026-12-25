import { planOfDay, type PlacedEntry } from './planEntries';

/** Something still to do on a day: film a video, or post it. */
export interface PlannedStep {
  entry: PlacedEntry;
  day: string;
  isFilming: boolean;
}

/** What is left to do on these days, in order. Posted videos are done. */
export const openSteps = (
  entries: readonly PlacedEntry[],
  days: readonly string[],
): PlannedStep[] =>
  days.flatMap((day) => {
    const plan = planOfDay(entries, day);
    const post = plan.post.filter(({ status }) => status !== 'posted');
    return [
      // Filmed and posted on one day is one line, about posting it.
      ...plan.film
        .filter((entry) => !post.includes(entry))
        .map((entry) => ({ entry, day, isFilming: true })),
      ...post.map((entry) => ({ entry, day, isFilming: false })),
    ];
  });
