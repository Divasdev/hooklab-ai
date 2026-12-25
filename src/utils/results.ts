import { platforms, type Platform } from '../types/hooks';
import {
  metrics,
  resultLimits,
  verdicts,
  type DayNumbers,
  type Metric,
  type Numbers,
  type PostedVideo,
  type ResultsChange,
  type Verdict,
  type VideoChange,
} from '../types/results';
import { purposes, type Purpose } from '../types/studio';
import { daysBetween, isDay, toDay } from './dates';
import { createId } from './localStore';

type Fields = Record<string, unknown>;
const isRecord = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const words = (value: unknown, max: number): string =>
  typeof value === 'string' ? value.slice(0, max).trim() : '';
const oneOf = <T extends string>(
  allowed: readonly T[],
  value: unknown,
): T | null => allowed.find((item) => item === value) ?? null;
const idOrNull = (value: unknown): string | null =>
  typeof value === 'string' && value ? value.slice(0, 80) : null;

// --- Numbers --------------------------------------------------------------------

export const noNumbers: Numbers = {
  views: null,
  likes: null,
  comments: null,
  shares: null,
  saves: null,
  followers: null,
  watchSeconds: null,
  watchedPercent: null,
};

/** What each number may be. Outside of it, it is a mistake and not a result. */
export const rangeOf = (metric: Metric): { min: number; max: number } =>
  metric === 'followers'
    ? { min: -resultLimits.followers, max: resultLimits.followers }
    : metric === 'watchSeconds'
      ? { min: 0, max: resultLimits.seconds }
      : metric === 'watchedPercent'
        ? { min: 0, max: resultLimits.percent }
        : { min: 0, max: resultLimits.count };

/** Seconds and percentages have one decimal; everything else is counted. */
export const isCounted = (metric: Metric): boolean =>
  metric !== 'watchSeconds' && metric !== 'watchedPercent';

const parseNumbers = (value: Fields): Numbers =>
  Object.fromEntries(
    metrics.map((metric) => {
      const number = value[metric];
      const { min, max } = rangeOf(metric);
      return [
        metric,
        typeof number === 'number' && number >= min && number <= max
          ? isCounted(metric)
            ? Math.round(number)
            : Math.round(number * 10) / 10
          : null,
      ];
    }),
  ) as Numbers;

export const hasNumbers = (numbers: Numbers): boolean =>
  metrics.some((metric) => numbers[metric] !== null);

const byDay = (a: { day: string }, b: { day: string }): number =>
  a.day.localeCompare(b.day);

const parseDays = (value: unknown): DayNumbers[] => {
  const days = new Map<string, DayNumbers>();
  for (const item of Array.isArray(value) ? value : []) {
    if (!isRecord(item) || !isDay(item.day)) continue;
    const numbers = parseNumbers(item);
    if (!hasNumbers(numbers)) continue;
    days.set(item.day, {
      ...numbers,
      day: item.day,
      source: item.source === 'file' ? 'file' : 'typed',
    });
  }
  return [...days.values()].sort(byDay);
};

// --- Videos ---------------------------------------------------------------------

/** Only a web address becomes a link. */
export const cleanUrl = (value: unknown): string => {
  const text = words(value, resultLimits.url + 1);
  if (!text || text.length > resultLimits.url) return '';
  try {
    const url = new URL(
      /^[a-z][a-z\d+.-]*:/i.test(text) ? text : `https://${text}`,
    );
    return /^https?:$/.test(url.protocol) &&
      url.hostname.includes('.') &&
      url.href.length <= resultLimits.url
      ? url.href
      : '';
  } catch {
    return '';
  }
};

/** Keeps what is valid. Null when there is nothing to show. */
export const parseVideo = (value: unknown): PostedVideo | null => {
  if (!isRecord(value) || !isDay(value.day)) return null;
  const title = words(value.title, resultLimits.title);
  const platform = oneOf<Platform>(platforms, value.platform);
  if (!title || !platform) return null;
  const { seconds } = value;
  return {
    id: idOrNull(value.id) ?? createId(),
    title,
    platform,
    day: value.day,
    url: cleanUrl(value.url),
    hook: words(value.hook, resultLimits.hook),
    framework: words(value.framework, resultLimits.framework),
    purpose: oneOf<Purpose>(purposes, value.purpose),
    seconds:
      typeof seconds === 'number' &&
      seconds >= 1 &&
      seconds <= resultLimits.seconds
        ? Math.round(seconds)
        : null,
    verdict: oneOf<Verdict>(verdicts, value.verdict),
    projectId: idOrNull(value.projectId),
    scriptId: idOrNull(value.scriptId),
    entryId: idOrNull(value.entryId),
    createdAt:
      typeof value.createdAt === 'number' && Number.isFinite(value.createdAt)
        ? value.createdAt
        : 0,
    numbers: parseDays(value.numbers),
  };
};

export const newVideo = (
  fields: Partial<PostedVideo> & Pick<PostedVideo, 'title' | 'platform'>,
): PostedVideo => ({
  day: toDay(),
  url: '',
  hook: '',
  framework: '',
  purpose: null,
  seconds: null,
  verdict: null,
  projectId: null,
  scriptId: null,
  entryId: null,
  createdAt: Date.now(),
  numbers: [],
  ...fields,
  id: fields.id ?? createId(),
  title: fields.title.trim().slice(0, resultLimits.title),
});

export const newestFirst = (videos: readonly PostedVideo[]): PostedVideo[] =>
  [...videos].sort(
    (a, b) =>
      b.day.localeCompare(a.day) ||
      b.createdAt - a.createdAt ||
      a.id.localeCompare(b.id),
  );

// --- Changing them ----------------------------------------------------------------

/** The list after a change. Changing what isn't there does nothing. */
export const applyChange = (
  videos: readonly PostedVideo[],
  change: ResultsChange,
): PostedVideo[] => {
  const list = new Map(videos.map((video) => [video.id, video]));
  const alter = (
    id: string,
    next: (video: PostedVideo) => PostedVideo,
  ): void => {
    const video = list.get(id);
    if (video) list.set(id, next(video));
  };
  for (const video of change.put ?? []) list.set(video.id, video);
  for (const { id, fields } of change.edit ?? []) {
    alter(id, (video) => ({ ...video, ...fields }));
  }
  for (const { videoId, numbers } of change.numbers ?? []) {
    alter(videoId, (video) => ({
      ...video,
      numbers: [
        ...video.numbers.filter(({ day }) => day !== numbers.day),
        numbers,
      ].sort(byDay),
    }));
  }
  for (const { videoId, day } of change.dropNumbers ?? []) {
    alter(videoId, (video) => ({
      ...video,
      numbers: video.numbers.filter((item) => item.day !== day),
    }));
  }
  for (const id of change.remove ?? []) list.delete(id);
  return [...list.values()];
};

/** The change that takes `change` back, for a list as it was before. */
export const undoOf = (
  videos: readonly PostedVideo[],
  change: ResultsChange,
): ResultsChange => {
  const before = new Map(videos.map((video) => [video.id, video]));
  const put: PostedVideo[] = [];
  const remove: string[] = [];
  const back = (id: string): void => {
    const video = before.get(id);
    if (video) put.push(video);
  };
  for (const { id } of change.put ?? []) {
    if (before.has(id)) back(id);
    else remove.push(id);
  }
  (change.remove ?? []).forEach(back);

  const numbers: NonNullable<ResultsChange['numbers']> = [];
  const dropNumbers: NonNullable<ResultsChange['dropNumbers']> = [];
  for (const { videoId, day } of [
    ...(change.numbers ?? []).map((item) => ({
      videoId: item.videoId,
      day: item.numbers.day,
    })),
    ...(change.dropNumbers ?? []),
  ]) {
    const video = before.get(videoId);
    if (!video) continue;
    const old = video.numbers.find((item) => item.day === day);
    if (old) numbers.push({ videoId, numbers: old });
    else dropNumbers.push({ videoId, day });
  }
  const edit = (change.edit ?? []).flatMap(({ id, fields }) => {
    const video = before.get(id);
    return video
      ? [
          {
            id,
            fields: Object.fromEntries(
              Object.keys(fields).map((name) => [
                name,
                video[name as keyof VideoChange],
              ]),
            ),
          },
        ]
      : [];
  });
  return {
    ...(put.length > 0 ? { put } : {}),
    ...(edit.length > 0 ? { edit } : {}),
    ...(numbers.length > 0 ? { numbers } : {}),
    ...(dropNumbers.length > 0 ? { dropNumbers } : {}),
    ...(remove.length > 0 ? { remove } : {}),
  };
};

// --- Telling videos apart -----------------------------------------------------------

/**
 * The same video has many addresses: short links, tracking codes, a phone's
 * version of the site. Two with the same key are one video.
 */
export const urlKey = (value: string): string => {
  const clean = cleanUrl(value);
  if (!clean) return '';
  const url = new URL(clean);
  const host = url.hostname.toLowerCase().replace(/^(www|m|mobile)\./, '');
  const path = url.pathname.replace(/\/+$/, '');
  if (host === 'youtu.be') return `youtube:${path.slice(1).split('/')[0]}`;
  if (host === 'youtube.com' || host === 'studio.youtube.com') {
    const id =
      url.searchParams.get('v') ??
      path.match(/^\/(?:shorts|embed|live|video)\/([\w-]+)/)?.[1];
    if (id) return `youtube:${id}`;
  }
  if (host === 'instagram.com') {
    const id = path.match(/\/(?:reel|reels|p|tv)\/([\w-]+)/)?.[1];
    if (id) return `instagram:${id}`;
  }
  if (host === 'tiktok.com') {
    const id = path.match(/\/(?:video|photo)\/(\d+)/)?.[1];
    if (id) return `tiktok:${id}`;
  }
  // Elsewhere the question part can be what tells two videos apart.
  return `${host}${path}${url.search}`;
};

/** The platform an address belongs to, when it says so. */
export const platformOfUrl = (value: string): Platform | null => {
  const key = urlKey(value);
  if (/^(youtube:|youtube\.com|youtu\.be)/.test(key)) return 'YouTube Shorts';
  if (/^instagram(:|\.com)/.test(key)) return 'Instagram Reels';
  return /^(tiktok:|tiktok\.com|vm\.tiktok\.com|vt\.tiktok\.com)/.test(key)
    ? 'TikTok'
    : null;
};

const titleKey = (title: string): string =>
  title
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim();

type Named = Pick<PostedVideo, 'title' | 'platform' | 'day' | 'url'>;

const nameKey = ({ title, platform, day }: Named): string =>
  `${day}|${platform}|${titleKey(title) || title}`;

/** What makes a video this one: its address, or its title, platform and day. */
export const keyOfVideo = (video: Named): string =>
  urlKey(video.url) || nameKey(video);

export interface VideoIndex<T extends Named> {
  add: (video: T) => void;
  /** Same address; or same title, platform and day, unless addresses differ. */
  find: (video: Named) => T | undefined;
}

/** Looks videos up without reading every address again for every question. */
export const indexVideos = <T extends Named>(
  videos: readonly T[] = [],
): VideoIndex<T> => {
  const byUrl = new Map<string, T>();
  const byName = new Map<string, Array<{ url: string; video: T }>>();
  const add = (video: T): void => {
    const url = urlKey(video.url);
    const name = nameKey(video);
    if (url && !byUrl.has(url)) byUrl.set(url, video);
    byName.set(name, [...(byName.get(name) ?? []), { url, video }]);
  };
  videos.forEach(add);
  return {
    add,
    find: (video) => {
      const url = urlKey(video.url);
      return (
        (url ? byUrl.get(url) : undefined) ??
        byName.get(nameKey(video))?.find((item) => !url || !item.url)?.video
      );
    },
  };
};

/** A hook marked "I posted this" on this platform. */
export const findPosted = (
  videos: readonly PostedVideo[],
  hook: string,
  platform: Platform,
): PostedVideo | undefined =>
  videos.find((video) => video.hook === hook && video.platform === platform);

// --- What still needs a look ----------------------------------------------------------

/** Posted at least two days ago, and nothing says yet how it did. */
export const waitingForResult = (
  videos: readonly PostedVideo[],
  today: string = toDay(),
): PostedVideo[] =>
  videos.filter(
    ({ day, verdict, numbers }) =>
      !verdict && numbers.length === 0 && daysBetween(day, today) >= 2,
  );

// --- In words ---------------------------------------------------------------------------

export const formatCount = (value: number): string =>
  value.toLocaleString('en-IN', { maximumFractionDigits: 1 });

export const formatMetric = (metric: Metric, value: number): string =>
  metric === 'watchSeconds'
    ? `${formatCount(value)} s`
    : metric === 'watchedPercent'
      ? `${formatCount(value)}%`
      : formatCount(value);

/** "CURIOSITY GAP" as "Curiosity gap". */
export const readableStyle = (framework: string): string =>
  framework.charAt(0).toUpperCase() + framework.slice(1).toLowerCase();

export const plural = (count: number, one: string, many = `${one}s`): string =>
  `${formatCount(count)} ${count === 1 ? one : many}`;
