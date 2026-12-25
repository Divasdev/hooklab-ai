import { purposeLabels } from '../data/studio';
import type {
  DayNumbers,
  Metric,
  PostedVideo,
  Verdict,
} from '../types/results';
import { addDays, daysBetween, fromDay } from './dates';
import { formatCount, readableStyle } from './results';

/**
 * What the creator's own records say. Two rules keep it honest: videos are only
 * compared at the same age, because an older one had more time to be watched;
 * and nothing is claimed from fewer than `enough` of them.
 */

/** Videos a group needs before anything is said about it. */
export const enough = 4;
/** This far above or below the usual counts as better or worse. */
export const clearlyAbove = 1.25;
export const clearlyBelow = 0.75;
/** So many out of a hundred did well: worth doing again. */
const mostly = 0.6;

// --- Age ----------------------------------------------------------------------------

export const ages = ['early', 'week', 'month', 'older'] as const;
export type Age = (typeof ages)[number];

/** Days since posting that count as the same age. */
export const ageRanges: Record<
  Age,
  { from: number; to: number; middle: number; label: string; old: string }
> = {
  early: { from: 1, to: 3, middle: 2, label: 'after 2 days', old: '2 days' },
  week: { from: 5, to: 10, middle: 7, label: 'after a week', old: 'a week' },
  month: {
    from: 21,
    to: 45,
    middle: 30,
    label: 'after a month',
    old: 'a month',
  },
  older: {
    from: 46,
    to: Infinity,
    middle: Infinity,
    label: 'over 45 days',
    old: 'over 45 days',
  },
};

export const ageOf = (video: PostedVideo, day: string): number =>
  daysBetween(video.day, day);

/** Its numbers at that age: from the day closest to the middle of it. */
export const numbersAt = (
  video: PostedVideo,
  age: Age,
  metric?: Metric,
): DayNumbers | null => {
  const { from, to, middle } = ageRanges[age];
  const distance = ({ day }: DayNumbers): number =>
    middle === Infinity
      ? -ageOf(video, day)
      : Math.abs(ageOf(video, day) - middle);
  return video.numbers
    .filter((numbers) => {
      const days = ageOf(video, numbers.day);
      return (
        days >= from && days <= to && (!metric || numbers[metric] !== null)
      );
    })
    .reduce<DayNumbers | null>(
      (best, numbers) =>
        best && distance(best) <= distance(numbers) ? best : numbers,
      null,
    );
};

export const valueAt = (
  video: PostedVideo,
  age: Age,
  metric: Metric,
): number | null => numbersAt(video, age, metric)?.[metric] ?? null;

/** The middle one: half did better and half did worse. */
export const median = (values: readonly number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
};

/** The age most of these videos have numbers for. */
export const bestAge = (
  videos: readonly PostedVideo[],
  metric: Metric,
): Age => {
  const count = (age: Age): number =>
    videos.filter((video) => valueAt(video, age, metric) !== null).length;
  return ['week' as const, ...ages].reduce((best, age) =>
    count(age) > count(best) ? age : best,
  );
};

// --- One video next to the others ---------------------------------------------------------

export interface Comparison {
  age: Age;
  /** Days since posting when it was counted. */
  days: number;
  views: number;
  /** The median of the others on the same platform at the same age. */
  usual: number;
  others: number;
  times: number;
}

/** Views by age and platform in order of size, worked out once for a list. */
const sortedViews = new WeakMap<
  readonly PostedVideo[],
  Map<string, number[]>
>();
const viewsOf = (videos: readonly PostedVideo[]): Map<string, number[]> => {
  const known = sortedViews.get(videos);
  if (known) return known;
  const lists = new Map<string, number[]>();
  for (const video of videos) {
    for (const age of ages) {
      const views = valueAt(video, age, 'views');
      if (views === null) continue;
      const key = `${age} ${video.platform}`;
      const list = lists.get(key);
      if (list) list.push(views);
      else lists.set(key, [views]);
    }
  }
  lists.forEach((list) => list.sort((a, b) => a - b));
  sortedViews.set(videos, lists);
  return lists;
};

/**
 * Views next to the creator's other videos, at the latest age that allows it.
 * The video has to be one of `videos`.
 */
export const compareViews = (
  video: PostedVideo,
  videos: readonly PostedVideo[],
): Comparison | null => {
  for (const age of [...ages].reverse()) {
    const mine = numbersAt(video, age, 'views');
    if (mine?.views == null) continue;
    const all = viewsOf(videos).get(`${age} ${video.platform}`) ?? [];
    const at = all.indexOf(mine.views);
    const others = [...all.slice(0, at), ...all.slice(at + 1)];
    if (others.length < enough) continue;
    const usual = median(others);
    if (usual <= 0) continue;
    return {
      age,
      days: ageOf(video, mine.day),
      views: mine.views,
      usual,
      others: others.length,
      times: mine.views / usual,
    };
  }
  return null;
};

export interface Outcome {
  verdict: Verdict;
  /** The numbers behind it; null when the creator said so. */
  comparison: Comparison | null;
}

/** What the creator says goes first; without that, the numbers decide. */
export const outcomeOf = (
  video: PostedVideo,
  videos: readonly PostedVideo[],
): Outcome | null => {
  if (video.verdict) return { verdict: video.verdict, comparison: null };
  const comparison = compareViews(video, videos);
  if (!comparison) return null;
  return {
    verdict:
      comparison.times >= clearlyAbove
        ? 'worked'
        : comparison.times <= clearlyBelow
          ? 'flopped'
          : 'average',
    comparison,
  };
};

export type Outcomes = ReadonlyMap<string, Outcome>;
export const outcomesOf = (videos: readonly PostedVideo[]): Outcomes =>
  new Map(
    videos.flatMap((video) => {
      const outcome = outcomeOf(video, videos);
      return outcome ? [[video.id, outcome] as const] : [];
    }),
  );

// --- Groups -------------------------------------------------------------------------------

export const dimensions = [
  'framework',
  'platform',
  'length',
  'weekday',
  'purpose',
] as const;
export type Dimension = (typeof dimensions)[number];

export const dimensionLabels: Record<Dimension, string> = {
  framework: 'Hook style',
  platform: 'Platform',
  length: 'Length',
  weekday: 'Weekday',
  purpose: 'Purpose',
};

const lengths: Array<{ to: number; label: string }> = [
  { to: 15, label: 'Up to 15 s' },
  { to: 30, label: '16 to 30 s' },
  { to: 45, label: '31 to 45 s' },
  { to: 60, label: '46 to 60 s' },
  { to: Infinity, label: 'Over a minute' },
];
const weekdays = [
  ...['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
  ...['Saturday', 'Sunday'],
];

/** Where a video belongs, or null when that isn't known. */
export const groupOf = (
  video: PostedVideo,
  dimension: Dimension,
): string | null => {
  switch (dimension) {
    case 'framework':
      return video.framework ? readableStyle(video.framework) : null;
    case 'platform':
      return video.platform;
    case 'length': {
      const { seconds } = video;
      return seconds === null
        ? null
        : (lengths.find(({ to }) => seconds <= to)?.label ?? null);
    }
    case 'weekday':
      return weekdays[(fromDay(video.day).getDay() + 6) % 7];
    case 'purpose':
      return video.purpose ? purposeLabels[video.purpose] : null;
  }
};

/** Lengths and weekdays keep their own order; the rest goes by what it got. */
const naturalOrder: Partial<Record<Dimension, string[]>> = {
  length: lengths.map(({ label }) => label),
  weekday: weekdays,
};

export interface Group {
  label: string;
  /** The videos with this number at this age. */
  videos: PostedVideo[];
  /** Null when there are too few to say anything. */
  median: number | null;
}

export interface GroupComparison {
  groups: Group[];
  /** With a number at this age, but nobody knows which group. */
  unknownGroup: PostedVideo[];
  /** No such number around that age. */
  noNumber: PostedVideo[];
}

export const compareGroups = (
  videos: readonly PostedVideo[],
  {
    dimension,
    metric,
    age,
  }: { dimension: Dimension; metric: Metric; age: Age },
): GroupComparison => {
  const groups = new Map<string, PostedVideo[]>();
  const unknownGroup: PostedVideo[] = [];
  const noNumber: PostedVideo[] = [];
  for (const video of videos) {
    const label = groupOf(video, dimension);
    if (valueAt(video, age, metric) === null) noNumber.push(video);
    else if (label === null) unknownGroup.push(video);
    else groups.set(label, [...(groups.get(label) ?? []), video]);
  }
  const order = naturalOrder[dimension];
  return {
    unknownGroup,
    noNumber,
    groups: [...groups]
      .map(([label, members]) => ({
        label,
        videos: members,
        median:
          members.length < enough
            ? null
            : median(
                members.flatMap((video) => valueAt(video, age, metric) ?? []),
              ),
      }))
      .sort((a, b) =>
        order
          ? order.indexOf(a.label) - order.indexOf(b.label)
          : (b.median ?? -Infinity) - (a.median ?? -Infinity) ||
            b.videos.length - a.videos.length ||
            a.label.localeCompare(b.label),
      ),
  };
};

// --- Two periods -----------------------------------------------------------------------------

export const periods = [28, 90] as const;
export type Period = (typeof periods)[number];

export interface PeriodSummary {
  from: string;
  to: string;
  posted: PostedVideo[];
  /** Those with the number at that age. */
  counted: PostedVideo[];
  median: number | null;
}

/** The last days next to as many before them, each video at the same age. */
export const comparePeriods = (
  videos: readonly PostedVideo[],
  { length, metric, age }: { length: number; metric: Metric; age: Age },
  today: string,
): { now: PeriodSummary; before: PeriodSummary } => {
  const summarise = (from: string, to: string): PeriodSummary => {
    const posted = videos.filter(({ day }) => day >= from && day <= to);
    const counted = posted.filter(
      (video) => valueAt(video, age, metric) !== null,
    );
    return {
      from,
      to,
      posted,
      counted,
      median:
        counted.length < enough
          ? null
          : median(
              counted.flatMap((video) => valueAt(video, age, metric) ?? []),
            ),
    };
  };
  return {
    now: summarise(addDays(today, 1 - length), today),
    before: summarise(addDays(today, 1 - 2 * length), addDays(today, -length)),
  };
};

// --- What did well ------------------------------------------------------------------------------

export interface Win {
  /** Goes after "Because": "“Question hook” openings did well: 3 of 4". */
  reason: string;
  /** The records it rests on. */
  videos: PostedVideo[];
}

const describeGroup = (dimension: Dimension, label: string): string => {
  switch (dimension) {
    case 'framework':
      return `“${label}” openings`;
    case 'length':
      return `videos of ${label.charAt(0).toLowerCase()}${label.slice(1)}`.replace(
        'videos of over',
        'videos over',
      );
    case 'purpose':
      return `videos for “${label}”`;
    case 'weekday':
      return `videos posted on a ${label}`;
    case 'platform':
      return `videos on ${label}`;
  }
};

/** Groups that mostly did well, and better than the rest did. */
export const findPatterns = (
  videos: readonly PostedVideo[],
  outcomes: Outcomes,
): Win[] =>
  (['framework', 'purpose', 'length'] as const)
    .flatMap((dimension) => {
      const groups = new Map<string, PostedVideo[]>();
      for (const video of videos) {
        const label = groupOf(video, dimension);
        if (label === null || !outcomes.has(video.id)) continue;
        groups.set(label, [...(groups.get(label) ?? []), video]);
      }
      const share = (members: readonly PostedVideo[]): number =>
        members.filter(({ id }) => outcomes.get(id)?.verdict === 'worked')
          .length / members.length;
      const all = [...groups.values()].flat();
      return [...groups].flatMap(([label, members]) => {
        const rate = share(members);
        const rest = all.filter((video) => !members.includes(video));
        if (
          members.length < enough ||
          rate < mostly ||
          (rest.length > 0 && rate <= share(rest))
        ) {
          return [];
        }
        const worked = Math.round(rate * members.length);
        return [
          {
            rate,
            reason: `${describeGroup(dimension, label)} did well: ${worked} of ${members.length}`,
            videos: members,
          },
        ];
      });
    })
    .sort((a, b) => b.rate - a.rate || b.videos.length - a.videos.length)
    .map(({ reason, videos: members }) => ({ reason, videos: members }));

const cut = (text: string, max: number): string =>
  text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;

/** "2.1 times" */
export const formatTimes = (times: number): string =>
  `${formatCount(Math.round(times * 10) / 10)} times`;

/** The videos that did well, the clearest first. */
export const findWinners = (
  videos: readonly PostedVideo[],
  outcomes: Outcomes,
): PostedVideo[] => {
  const weight = (video: PostedVideo): number =>
    compareViews(video, videos)?.times ?? 0;
  const latestViews = ({ numbers }: PostedVideo): number =>
    numbers.reduce((views, item) => item.views ?? views, 0);
  return videos
    .filter(({ id }) => outcomes.get(id)?.verdict === 'worked')
    .map((video) => ({
      video,
      times: weight(video),
      views: latestViews(video),
    }))
    .sort((a, b) => b.times - a.times || b.views - a.views)
    .map(({ video }) => video);
};

/** Reasons for the next idea: patterns first, then single videos. */
export const findWins = (
  videos: readonly PostedVideo[],
  outcomes: Outcomes = outcomesOf(videos),
): Win[] => [
  ...findPatterns(videos, outcomes).slice(0, 3),
  ...findWinners(videos, outcomes)
    .slice(0, 3)
    .map((video) => {
      const comparison = compareViews(video, videos);
      return {
        reason: `“${cut(video.hook || video.title, 70)}” did well: ${
          comparison && comparison.times >= clearlyAbove
            ? `${formatTimes(comparison.times)} your usual views`
            : 'you said it worked'
        }`,
        videos: [video],
      };
    }),
];
