import type { PlanEntry } from '../types/calendar';
import type { PostedVideo, ReviewFinding, ReviewVideo } from '../types/results';
import { metrics, reviewLimits } from '../types/results';
import { metricLabels, verdictLabels } from '../data/results';
import { purposeLabels } from '../data/studio';
import { addDays, daysBetween, formatDay } from './dates';
import {
  ageRanges,
  ages,
  clearlyAbove,
  clearlyBelow,
  compareViews,
  enough,
  findPatterns,
  formatTimes,
  numbersAt,
  outcomesOf,
} from './insights';
import { formatCount, formatMetric, plural, readableStyle } from './results';

/**
 * What one week of posting showed, by rules and without AI. Every line names
 * the videos it rests on, so the creator can look for themselves.
 */

export const lineKinds = [
  'posted',
  'above',
  'below',
  'usual',
  'repeat',
  'little',
  'measure',
  'plan',
] as const;
export type LineKind = (typeof lineKinds)[number];

export interface ReviewLine {
  kind: LineKind;
  text: string;
  videos: PostedVideo[];
  /** Planned videos marked as posted that have no result here yet. */
  entries?: PlanEntry[];
}

export interface WeekReview {
  from: string;
  to: string;
  lines: ReviewLine[];
}

/** Lines of one kind; a creator with forty videos doesn't need forty of them. */
const most = 4;

/** The ages it has reached without numbers from around then. */
export const missingAges = (
  video: PostedVideo,
  today: string,
): Array<(typeof ages)[number]> => {
  const days = daysBetween(video.day, today);
  return ages.filter((age) => {
    const { from, to } = ageRanges[age];
    return days >= from && days <= to && !numbersAt(video, age);
  });
};

const named = (video: PostedVideo): string => `“${video.title}”`;

const describeAge = (days: number): string =>
  `${plural(days, 'day')} after posting`;

export const reviewWeek = (
  videos: readonly PostedVideo[],
  entries: readonly PlanEntry[],
  /** The last of its seven days. */
  to: string,
  today: string,
): WeekReview => {
  const from = addDays(to, -6);
  const inWeek = (day: string): boolean => day >= from && day <= to;
  const lines: ReviewLine[] = [];
  const add = (
    kind: LineKind,
    text: string,
    about: PostedVideo[],
    planned?: PlanEntry[],
  ): void => {
    lines.push({
      kind,
      text,
      videos: about,
      ...(planned ? { entries: planned } : {}),
    });
  };

  // What was posted.
  const posted = videos.filter(({ day }) => inWeek(day));
  const before = videos.filter(
    ({ day }) => day >= addDays(from, -7) && day < from,
  );
  add(
    'posted',
    posted.length === 0
      ? `Nothing here was posted in these 7 days. In the 7 days before: ${plural(before.length, 'video')}.`
      : `You posted ${plural(posted.length, 'video')}. In the 7 days before: ${formatCount(before.length)}.`,
    posted,
  );

  // What stood out: videos somebody looked at in this week.
  const looked = videos.filter(({ numbers }) =>
    numbers.some(({ day }) => inWeek(day)),
  );
  const compared = looked.flatMap((video) => {
    const comparison = compareViews(video, videos);
    return comparison ? [{ video, comparison }] : [];
  });
  const sentence = ({
    video,
    comparison: { views, days, usual, others, times },
  }: (typeof compared)[number]): string =>
    `${named(video)} had ${plural(views, 'view')} ${describeAge(days)}, ${formatTimes(times)} your usual. Usual is ${formatCount(usual)}: the middle one of your ${others} other ${video.platform} videos at about that age.`;
  compared
    .filter(({ comparison }) => comparison.times >= clearlyAbove)
    .sort((a, b) => b.comparison.times - a.comparison.times)
    .slice(0, most)
    .forEach((item) => add('above', sentence(item), [item.video]));
  compared
    .filter(({ comparison }) => comparison.times <= clearlyBelow)
    .sort((a, b) => a.comparison.times - b.comparison.times)
    .slice(0, 2)
    .forEach((item) => add('below', sentence(item), [item.video]));
  const middle = compared.filter(
    ({ comparison: { times } }) => times > clearlyBelow && times < clearlyAbove,
  );
  if (middle.length > 0 && middle.length === compared.length) {
    add(
      'usual',
      `${middle.length === 1 ? 'One video did' : `${formatCount(middle.length)} videos did`} about as well as you usually do.`,
      middle.map(({ video }) => video),
    );
  }

  // What to do again.
  for (const { reason, videos: about } of findPatterns(
    videos,
    outcomesOf(videos),
  ).slice(0, 2)) {
    add('repeat', `Do it again: ${reason}.`, about);
  }

  // What can't be said yet.
  const tooFew = looked.filter(
    (video) =>
      !compareViews(video, videos) &&
      video.numbers.some(({ views }) => views !== null),
  );
  if (tooFew.length > 0) {
    add(
      'little',
      `Too little to say if ${tooFew.length === 1 ? 'this is' : 'these are'} good: it takes ${enough} other videos on the same platform, measured at about the same age.`,
      tooFew,
    );
  }

  // What to finish measuring, as of today and not of the week looked at.
  const waiting = videos.flatMap((video) => {
    const age = missingAges(video, today).at(-1);
    // An old video says nothing new by being old, unless nothing is known.
    return age && (age !== 'older' || (!video.verdict && !video.numbers.length))
      ? [{ video, age }]
      : [];
  });
  for (const age of ages) {
    const about = waiting
      .filter((item) => item.age === age)
      .map(({ video }) => video);
    if (about.length === 0) continue;
    add(
      'measure',
      age === 'older'
        ? `${plural(about.length, 'older video has', 'older videos have')} no numbers at all.`
        : `Look up the numbers of ${plural(about.length, 'video')} now, about ${ageRanges[age].old} after posting. Only videos of the same age can be compared.`,
      about,
    );
  }
  const linked = new Set(videos.flatMap(({ entryId }) => entryId ?? []));
  const missing = entries.filter(
    ({ id, status }) => status === 'posted' && !linked.has(id),
  );
  if (missing.length > 0) {
    add(
      'plan',
      `${plural(missing.length, 'video')} in your plan ${missing.length === 1 ? 'is' : 'are'} marked as posted and not here yet.`,
      [],
      missing,
    );
  }
  return { from, to, lines };
};

// --- For the AI -------------------------------------------------------------------------

/** Everything known about a video in one line, numbers with their day. */
export const factsOf = (video: PostedVideo): string => {
  const latest = video.numbers.at(-1);
  return [
    `${video.platform}, posted ${formatDay(video.day)}`,
    video.hook && `first line "${video.hook.replace(/"/g, "'").slice(0, 120)}"`,
    video.framework && `${readableStyle(video.framework)} opening`,
    video.purpose && `made for ${purposeLabels[video.purpose].toLowerCase()}`,
    video.seconds && `${video.seconds} seconds long`,
    video.verdict &&
      `the creator says: ${verdictLabels[video.verdict].toLowerCase()}`,
    latest &&
      `${plural(daysBetween(video.day, latest.day), 'day')} after posting: ${metrics
        .flatMap((metric) => {
          const value = latest[metric];
          return value === null
            ? []
            : `${metricLabels[metric].toLowerCase()} ${formatMetric(metric, value)}`;
        })
        .join(', ')}`,
  ]
    .filter(Boolean)
    .join('; ')
    .slice(0, reviewLimits.facts);
};

/** The lines and the videos behind them, as the server gets them. */
export const reviewRequest = (
  lines: readonly ReviewLine[],
): {
  findings: ReviewFinding[];
  videos: ReviewVideo[];
  sources: PostedVideo[];
} => {
  const sources: PostedVideo[] = [];
  const findings = lines
    .slice(0, reviewLimits.findings)
    .map(({ text, videos, entries }) => ({
      text: [text, ...(entries ?? []).slice(0, 4).map(({ title }) => title)]
        .join(' ')
        .slice(0, reviewLimits.finding),
      videos: videos.flatMap((video) => {
        const known = sources.indexOf(video);
        if (known >= 0) return known;
        if (sources.length >= reviewLimits.videos) return [];
        return sources.push(video) - 1;
      }),
    }));
  return {
    findings,
    videos: sources.map((video) => ({
      title: video.title.slice(0, reviewLimits.title),
      facts: factsOf(video),
    })),
    sources,
  };
};
