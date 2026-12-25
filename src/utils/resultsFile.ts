import { platforms, type Platform } from '../types/hooks';
import {
  metrics,
  resultLimits,
  verdicts,
  type DayNumbers,
  type Metric,
  type PostedVideo,
  type ResultsChange,
  type Verdict,
  type VideoChange,
} from '../types/results';
import { purposes, type Purpose } from '../types/studio';
import { purposeLabels } from '../data/studio';
import { verdictLabels } from '../data/results';
import { csvCell } from './calendar';
import { formatDay, isDay, toDay } from './dates';
import {
  cleanUrl,
  hasNumbers,
  indexVideos,
  isCounted,
  keyOfVideo,
  newVideo,
  noNumbers,
  platformOfUrl,
  rangeOf,
  urlKey,
} from './results';

/**
 * Results from a spreadsheet file. Platforms call the same thing by different
 * names and write days and numbers in their own ways, so everything here is a
 * guess the creator sees, and can change, before anything is saved.
 */

export const targets = [
  'title',
  'day',
  'url',
  'platform',
  'measured',
  ...metrics,
  'seconds',
  'hook',
  'framework',
  'purpose',
  'verdict',
] as const;
export type Target = (typeof targets)[number];

// --- Which column is what ---------------------------------------------------------

/** Headings as platforms and this app write them, the surest first. */
const headings: Record<Target, string[]> = {
  title: [
    'title',
    'video title',
    'post title',
    'content title',
    'description',
    'caption',
    'video',
    'name',
    'post',
  ],
  day: [
    'video publish time',
    'publish time',
    'post time',
    'posted on',
    'published on',
    'publish date',
    'published at',
    'published',
    'date posted',
    'post date',
    'upload date',
    'created time',
    'posted',
    'time published',
    'date',
  ],
  url: [
    'address',
    'url',
    'permalink',
    'video link',
    'post link',
    'video url',
    'link',
    'content',
  ],
  platform: ['platform', 'network', 'app', 'channel type'],
  measured: ['numbers from', 'measured on', 'as of', 'date measured'],
  views: ['views', 'total views', 'video views', 'view count', 'plays'],
  likes: ['likes', 'total likes', 'like count'],
  comments: ['comments', 'total comments', 'comments added', 'comment count'],
  shares: ['shares', 'total shares', 'share count'],
  saves: ['saves', 'total saves', 'saved', 'total favorites', 'favorites'],
  followers: [
    'followers gained',
    'new followers',
    'follows',
    'subscribers gained',
    'subscribers',
    'followers',
  ],
  watchSeconds: [
    'average watch time',
    'average view duration',
    'avg watch time',
    'avg view duration',
    'average time watched',
  ],
  watchedPercent: [
    'percentage watched',
    'average percentage viewed',
    'avg percentage viewed',
  ],
  seconds: [
    'length',
    'length in seconds',
    'duration sec',
    'duration',
    'video length',
    'video duration',
  ],
  hook: ['first line', 'hook', 'opening line'],
  framework: ['hook style', 'style', 'framework'],
  purpose: ['purpose', 'goal'],
  verdict: ['how it did', 'verdict'],
};

const plain = (heading: string): string =>
  heading
    .toLowerCase()
    .replace(/\((?:%|sec|seconds|s)\)/g, (unit) =>
      unit === '(%)' ? '' : ' sec',
    )
    .replace(/[^a-z\d]+/g, ' ')
    .trim();

/** What each column seems to hold; null for the ones nobody needs. */
export const guessColumns = (rows: string[][]): Array<Target | null> => {
  const names = rows[0].map(plain);
  const result: Array<Target | null> = names.map(() => null);
  const holds = (at: number, test: (cell: string) => boolean): boolean =>
    rows.slice(1, 20).some((row) => test(row[at]));
  for (const target of targets) {
    for (const heading of headings[target]) {
      const at = names.findIndex(
        (name, index) =>
          result[index] === null &&
          (name === heading || name === `${heading} sec`) &&
          // Instagram has a "Date" that says "Lifetime", and YouTube calls the
          // code of a video "Content", which elsewhere is something else.
          (target !== 'day' || holds(index, (cell) => /\d/.test(cell))) &&
          (heading !== 'content' ||
            holds(index, (cell) => isVideoCode(cell) || cleanUrl(cell) !== '')),
      );
      if (at < 0) continue;
      result[at] = target;
      break;
    }
  }
  return result;
};

/** YouTube's own code for a video, which its files give instead of a link. */
const isVideoCode = (cell: string): boolean => /^[\w-]{11}$/.test(cell);

/** The platform a file came from, when its headings or links say so. */
export const guessPlatform = (rows: string[][]): Platform | null => {
  const names = rows[0].map(plain);
  if (names.includes('video publish time')) return 'YouTube Shorts';
  for (const row of rows.slice(1, 20)) {
    for (const cell of row) {
      const platform = /^https?:/i.test(cell) ? platformOfUrl(cell) : null;
      if (platform) return platform;
    }
  }
  return null;
};

const readPlatform = (cell: string): Platform | null => {
  const text = cell.toLowerCase();
  return (
    platforms.find((platform) => platform.toLowerCase() === text) ??
    (/you ?tube|shorts/.test(text)
      ? 'YouTube Shorts'
      : /instagram|reel/.test(text)
        ? 'Instagram Reels'
        : /tik ?tok/.test(text)
          ? 'TikTok'
          : null)
  );
};

// --- Days ---------------------------------------------------------------------------

export const dayOrders = ['dmy', 'mdy'] as const;
export type DayOrder = (typeof dayOrders)[number];

const months = [
  ...['jan', 'feb', 'mar', 'apr', 'may', 'jun'],
  ...['jul', 'aug', 'sep', 'oct', 'nov', 'dec'],
];

interface DayParts {
  year: number | null;
  /** Known month and date, or two numbers whose order isn't known. */
  known: { month: number; date: number } | null;
  pair: [number, number] | null;
}

const fullYear = (year: string | undefined): number | null =>
  year === undefined
    ? null
    : year.length === 2
      ? 2000 + Number(year)
      : Number(year);

const splitDay = (cell: string): DayParts | string | null => {
  // A moment with its zone is a day where the creator is.
  if (/^\d{4}-\d{2}-\d{2}T.*(Z|[+-]\d{2}:?\d{2})$/i.test(cell)) {
    const moment = new Date(cell);
    return Number.isNaN(moment.getTime()) ? null : toDay(moment);
  }
  const text = cell
    .replace(/[T,\s]+\d{1,2}[:.]\d{2}([:.]\d{2})?.*$/i, '')
    .replace(/^(mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?\s+/i, '')
    .trim();
  const first = text.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  const compact = text.match(/^(20\d{2})(\d{2})(\d{2})$/);
  const iso = first ?? compact;
  if (iso) {
    return {
      year: Number(iso[1]),
      known: { month: Number(iso[2]), date: Number(iso[3]) },
      pair: null,
    };
  }
  const numbers = text.match(
    /^(\d{1,2})[-/.](\d{1,2})(?:[-/.](\d{4}|\d{2}))?$/,
  );
  if (numbers) {
    return {
      year: fullYear(numbers[3]),
      known: null,
      pair: [Number(numbers[1]), Number(numbers[2])],
    };
  }
  const named =
    text.match(
      /^(?<month>[a-z]{3,9})\.?\s+(?<date>\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(?<year>\d{4}))?$/i,
    ) ??
    text.match(
      /^(?<date>\d{1,2})(?:st|nd|rd|th)?[\s-]+(?<month>[a-z]{3,9})\.?(?:[,\s-]+(?<year>\d{4}|\d{2}))?$/i,
    );
  const month = months.indexOf(
    named?.groups?.month.slice(0, 3).toLowerCase() ?? '',
  );
  return named?.groups && month >= 0
    ? {
        year: fullYear(named.groups.year),
        known: { month: month + 1, date: Number(named.groups.date) },
        pair: null,
      }
    : null;
};

/**
 * "03/12/2026" is one day in Delhi and another in New York. A date above 12 in
 * the same column settles it for all of them; null when none does.
 */
export const findDayOrder = (cells: string[]): DayOrder | null => {
  let order: DayOrder | null = null;
  for (const cell of cells) {
    const parts = splitDay(cell);
    if (!parts || typeof parts === 'string' || !parts.pair) continue;
    const [a, b] = parts.pair;
    const says = a > 12 && b <= 12 ? 'dmy' : b > 12 && a <= 12 ? 'mdy' : null;
    // Both in one column: no order is right for all, so it is asked.
    if (says && order && says !== order) return null;
    order ??= says;
  }
  return order;
};

export type DayAnswer = { day: string } | { ask: 'order' | 'year' } | null;

/** The day in a cell. Null when it isn't one. */
export const readDay = (
  cell: string,
  { order, year }: { order: DayOrder | null; year: number | null },
  today: string,
): DayAnswer => {
  const parts = splitDay(cell);
  if (!parts) return null;
  if (typeof parts === 'string') return { day: parts };
  let { known } = parts;
  if (!known && parts.pair) {
    const [a, b] = parts.pair;
    if (!order && a !== b) return { ask: 'order' };
    known = order === 'mdy' ? { month: a, date: b } : { month: b, date: a };
  }
  if (!known) return null;
  const write = (value: number): string =>
    [
      value,
      String(known.month).padStart(2, '0'),
      String(known.date).padStart(2, '0'),
    ].join('-');
  if (parts.year !== null) {
    const day = write(parts.year);
    return isDay(day) ? { day } : null;
  }
  if (year === null) return { ask: 'year' };
  // A file of the last weeks can start in the year before.
  const day = write(year) > today ? write(year - 1) : write(year);
  return isDay(day) ? { day } : null;
};

// --- Numbers ------------------------------------------------------------------------

const scales: Record<string, number> = {
  k: 1e3,
  m: 1e6,
  mn: 1e6,
  b: 1e9,
  bn: 1e9,
  l: 1e5,
  lakh: 1e5,
  cr: 1e7,
  crore: 1e7,
};

/**
 * A number as platforms and spreadsheets write it. An empty cell is null, never
 * zero. Undefined means there is something, but it isn't a number to trust.
 */
export const readNumber = (
  cell: string,
  metric: Metric | 'seconds',
): number | null | undefined => {
  const isCount = metric !== 'seconds' && isCounted(metric);
  const isTime = metric === 'seconds' || metric === 'watchSeconds';
  let text = cell
    .normalize('NFKC')
    .replace(/^'/, '')
    // A minus as word processors write it.
    .replace(/^[−–](?=\d)/, '-')
    .replace(/[\s'’]+(?=\d{3}(\D|$))/g, '')
    .trim()
    .toLowerCase();
  if (/^(|[-–—]+|n\/?a|null|none|nan)$/.test(text)) return null;
  if (metric === 'watchedPercent') text = text.replace(/\s*%$/, '');
  if (isTime) {
    const clock = text.match(/^(?:(\d+):)?(\d{1,3}):(\d{2})(?:\.\d+)?$/);
    if (clock) {
      return (
        Number(clock[1] ?? 0) * 3600 + Number(clock[2]) * 60 + Number(clock[3])
      );
    }
    const said = text.match(
      /^(?:(\d+)\s*h\w*)?\s*(?:(\d+)\s*m\w*)?\s*(?:(\d+(?:\.\d+)?)\s*s\w*)?$/,
    );
    if (said && (said[1] || said[2] || said[3])) {
      return (
        Number(said[1] ?? 0) * 3600 +
        Number(said[2] ?? 0) * 60 +
        Number(said[3] ?? 0)
      );
    }
  }
  const match = text.match(/^([+-]?)(\d[\d.,]*|[.,]\d+)\s*([a-z]*)$/);
  if (!match) return undefined;
  const [, sign, digits, unit] = match;
  const scale = unit === '' ? 1 : isCount ? scales[unit] : undefined;
  if (scale === undefined) return undefined;

  // The last mark is the decimal one, unless every mark only groups digits.
  const marks = digits.replace(/\d/g, '');
  const last = marks.at(-1) ?? '';
  const at = last ? digits.lastIndexOf(last) : digits.length;
  const isMixed = new Set(marks).size === 2;
  const onlyGroups =
    !isMixed &&
    (marks.length > 1 ||
      // "1,234" views are over a thousand; "71,234" percent are not.
      (isCount &&
        digits.length - at === 4 &&
        !/^0/.test(digits) &&
        (scale === 1 || last === ',')));
  const whole = onlyGroups ? digits : digits.slice(0, at);
  const fraction = onlyGroups ? '' : digits.slice(at + 1);
  // Groups of three, or of two and then three as India writes them.
  if (
    /[.,]/.test(whole) &&
    ((isMixed && whole.includes(last)) ||
      !/^\d{1,3}([.,]\d{2,3})*[.,]\d{3}$/.test(whole))
  ) {
    return undefined;
  }
  const value =
    Number(`${sign}${whole.replace(/[.,]/g, '') || '0'}.${fraction || '0'}`) *
    scale;
  if (!Number.isFinite(value)) return undefined;
  // Nobody has 1.2 views, so that number was meant in another way.
  if (isCount && scale === 1 && !Number.isInteger(value)) return undefined;
  return isCount ? Math.round(value) : Math.round(value * 10) / 10;
};

// --- A row as a video --------------------------------------------------------------

export interface ImportSettings {
  /** What each column holds. */
  columns: Array<Target | null>;
  order: DayOrder | null;
  /** For days written without one. */
  year: number | null;
  /** For rows that don't say where they were posted. */
  platform: Platform | null;
  /** The day the numbers are from, unless a column says so. */
  measured: string;
}

export interface ImportRow {
  /** Its number in the spreadsheet. */
  line: number;
  title: string;
  /** What will be saved. Null when something has to be put right first. */
  video: PostedVideo | null;
  /** Why it can't be brought in. */
  problems: string[];
  /** What is left out of it, which doesn't stop the rest. */
  notes: string[];
  /** The video that is there already. */
  known: PostedVideo | null;
}

export interface ImportPlan {
  rows: ImportRow[];
  /** Questions only the creator can answer, about the whole file. */
  asks: Record<'order' | 'year' | 'platform', boolean>;
}

const names: Record<Metric, string> = {
  views: 'views',
  likes: 'likes',
  comments: 'comments',
  shares: 'shares',
  saves: 'saves',
  followers: 'followers gained',
  watchSeconds: 'average watch time',
  watchedPercent: 'percentage watched',
};

const byLabel = <T extends string>(
  labels: Record<T, string>,
  allowed: readonly T[],
  cell: string,
): T | null =>
  allowed.find(
    (item) =>
      item === cell.toLowerCase() ||
      labels[item].toLowerCase() === cell.toLowerCase(),
  ) ?? null;

/** This app writes ' in front of text a spreadsheet would run. */
const unguard = (cell: string): string => cell.replace(/^'(?=[=+@\-\t\r])/, '');
const firstLine = (cell: string): string => cell.split(/\r?\n/)[0].trim();

/**
 * The same video gets the same id from every import. When saving breaks off and
 * the list can't be read again either, a second try still adds nothing twice.
 */
const importId = (video: PostedVideo): string => {
  const key = keyOfVideo(video);
  let [a, b] = [0xdeadbeef, 0x41c6ce57];
  for (let at = 0; at < key.length; at += 1) {
    const code = key.charCodeAt(at);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a =
    Math.imul(a ^ (a >>> 16), 2246822507) ^
    Math.imul(b ^ (b >>> 13), 3266489909);
  b =
    Math.imul(b ^ (b >>> 16), 2246822507) ^
    Math.imul(a ^ (a >>> 13), 3266489909);
  return `file:${(b >>> 0).toString(36)}${(a >>> 0).toString(36)}`;
};

/** Reads every row with these settings, next to the videos already there. */
export const planImport = (
  table: { rows: string[][]; lines: number[] },
  settings: ImportSettings,
  videos: readonly PostedVideo[],
  today: string,
): ImportPlan => {
  const { columns } = settings;
  const asks = { order: false, year: false, platform: false };
  const known = indexVideos(videos);
  const byId = new Map(videos.map((video) => [video.id, video]));
  const inFile = indexVideos<PostedVideo & { lines: Map<string, number> }>();

  const rows = table.rows.slice(1).map((cells, index): ImportRow => {
    const line = table.lines[index + 1];
    const problems: string[] = [];
    const notes: string[] = [];
    const cellOf = (target: Target): string => {
      const at = columns.indexOf(target);
      return at < 0 ? '' : unguard(cells[at]);
    };
    const dayOf = (target: 'day' | 'measured', what: string): string | null => {
      const cell = cellOf(target);
      if (!cell) return null;
      const answer = readDay(cell, settings, today);
      if (!answer) {
        problems.push(`"${cell.slice(0, 40)}" isn't a day for ${what}.`);
        return null;
      }
      if ('ask' in answer) {
        asks[answer.ask] = true;
        problems.push(
          answer.ask === 'order'
            ? `"${cell.slice(0, 40)}" can be two different days. Say above which one comes first.`
            : `"${cell.slice(0, 40)}" has no year. Choose it above.`,
        );
        return null;
      }
      if (answer.day > today) {
        problems.push(`${formatDay(answer.day)} is still to come (${what}).`);
        return null;
      }
      return answer.day;
    };

    const title = firstLine(cellOf('title')).slice(0, resultLimits.title);
    if (!cellOf('day') && /^(grand )?total$/i.test(cells[0] || title)) {
      return {
        line,
        title: 'Total',
        video: null,
        problems: ['This row is a total, not a video.'],
        notes,
        known: null,
      };
    }
    if (!title) problems.push('It has no title.');

    const link = cellOf('url');
    let url = cleanUrl(link);
    const said = cellOf('platform');
    const platform =
      readPlatform(said) ?? platformOfUrl(url) ?? settings.platform;
    if (!platform) {
      asks.platform = true;
      problems.push('Say above where it was posted.');
    }
    if (platform === 'YouTube Shorts' && isVideoCode(link)) {
      url = `https://www.youtube.com/watch?v=${link}`;
    } else if (link && !url) {
      notes.push(`"${link.slice(0, 40)}" isn't an address, so it is left out.`);
    }

    const day = dayOf('day', 'posting');
    if (!day && !cellOf('day')) problems.push('It has no day of posting.');
    const measured = cellOf('measured')
      ? dayOf('measured', 'the numbers')
      : settings.measured;
    if (day && measured && measured < day) {
      problems.push(
        `Its numbers would be from ${formatDay(measured)}, before it was posted.`,
      );
    }

    const numbers: DayNumbers = {
      ...noNumbers,
      day: measured ?? today,
      source: 'file',
    };
    for (const metric of metrics) {
      const cell = cellOf(metric);
      const value = readNumber(cell, metric);
      const { min, max } = rangeOf(metric);
      if (
        value === undefined ||
        (value !== null && (value < min || value > max))
      ) {
        notes.push(
          `"${cell.slice(0, 40)}" isn't a number of ${names[metric]}, so it stays empty.`,
        );
      } else numbers[metric] = value;
    }
    const length = readNumber(cellOf('seconds'), 'seconds');
    const seconds =
      length && length >= 1 && length <= resultLimits.seconds
        ? Math.round(length)
        : null;
    if (length !== null && seconds === null) {
      notes.push(
        `"${cellOf('seconds').slice(0, 40)}" isn't a length, so it is left out.`,
      );
    }
    if (problems.length > 0 || !day || !platform) {
      return { line, title, video: null, problems, notes, known: null };
    }

    const video = newVideo({
      title,
      platform,
      day,
      url,
      hook: cellOf('hook').slice(0, resultLimits.hook),
      framework: cellOf('framework')
        .toUpperCase()
        .slice(0, resultLimits.framework),
      purpose: byLabel<Purpose>(purposeLabels, purposes, cellOf('purpose')),
      verdict: byLabel<Verdict>(verdictLabels, verdicts, cellOf('verdict')),
      seconds,
      numbers: hasNumbers(numbers) ? [numbers] : [],
    });
    if (video.numbers.length === 0) {
      notes.push('It has no numbers yet. The video itself is brought in.');
    }

    video.id = importId(video);

    // Its numbers of another day belong to the same video.
    const twin = inFile.find(video);
    const dayKey = video.numbers[0]?.day ?? '';
    if (twin) {
      const [first] = twin.lines.values();
      const repeated = twin.lines.get(dayKey) ?? (dayKey ? undefined : first);
      if (repeated !== undefined) {
        return {
          line,
          title,
          video: null,
          problems: [`It is the same video as row ${repeated}.`],
          notes,
          known: null,
        };
      }
      video.id = twin.id;
      twin.lines.set(dayKey, line);
    } else inFile.add({ ...video, lines: new Map([[dayKey, line]]) });
    return {
      line,
      title,
      video,
      problems,
      notes,
      // By its id when its title was changed here since the last import.
      known: known.find(video) ?? byId.get(video.id) ?? null,
    };
  });
  return { rows, asks };
};

export interface ImportOutcome {
  change: ResultsChange;
  added: number;
  updated: number;
  /** There already, and left alone or with nothing new in the file. */
  same: number;
  leftOut: number;
}

/** What saving this plan does. Doing it twice changes nothing more. */
export const outcomeOf = (
  plan: ImportPlan,
  onKnown: 'update' | 'skip',
): ImportOutcome => {
  const added = new Map<string, PostedVideo>();
  const edit: NonNullable<ResultsChange['edit']> = [];
  const numbers: NonNullable<ResultsChange['numbers']> = [];
  const updated = new Set<string>();
  const known = new Set<string>();
  let leftOut = 0;
  for (const row of plan.rows) {
    const { video } = row;
    if (!video) {
      leftOut += 1;
      continue;
    }
    const [fresh] = video.numbers;
    if (!row.known) {
      const before = added.get(video.id);
      added.set(
        video.id,
        before
          ? {
              ...before,
              numbers: [...before.numbers, ...video.numbers].sort((a, b) =>
                a.day.localeCompare(b.day),
              ),
            }
          : video,
      );
      continue;
    }
    const old = row.known;
    known.add(old.id);
    if (onKnown === 'skip') continue;
    // The creator's own entries win; the file only fills what is empty.
    const fields: VideoChange = {
      ...(!old.url && urlKey(video.url) ? { url: video.url } : {}),
      ...(!old.seconds && video.seconds ? { seconds: video.seconds } : {}),
      ...(!old.hook && video.hook ? { hook: video.hook } : {}),
      ...(!old.framework && video.framework
        ? { framework: video.framework }
        : {}),
      ...(!old.purpose && video.purpose ? { purpose: video.purpose } : {}),
      ...(!old.verdict && video.verdict ? { verdict: video.verdict } : {}),
    };
    if (Object.keys(fields).length > 0) {
      edit.push({ id: old.id, fields });
      updated.add(old.id);
    }
    if (!fresh) continue;
    const sameDay = old.numbers.find(({ day }) => day === fresh.day);
    const next: DayNumbers = { ...fresh };
    // A cell left empty in the file doesn't wipe a number that is known.
    for (const metric of metrics) next[metric] ??= sameDay?.[metric] ?? null;
    if (
      !sameDay ||
      metrics.some((metric) => next[metric] !== sameDay[metric])
    ) {
      numbers.push({ videoId: old.id, numbers: next });
      updated.add(old.id);
    }
  }
  const put = [...added.values()];
  return {
    change: {
      ...(put.length > 0 ? { put } : {}),
      ...(edit.length > 0 ? { edit } : {}),
      ...(numbers.length > 0 ? { numbers } : {}),
    },
    added: put.length,
    updated: updated.size,
    same: known.size - updated.size,
    leftOut,
  };
};

// --- And back to a file ------------------------------------------------------------

/** One row for each video and day. The importer above reads it back. */
export const buildResultsCsv = (videos: readonly PostedVideo[]): string => {
  const number = (value: number | null): string =>
    value === null ? '' : String(value);
  return [
    [
      ...['Title', 'Platform', 'Posted on', 'Address', 'First line'],
      ...['Hook style', 'Purpose', 'Length in seconds', 'How it did'],
      ...['Numbers from', 'Views', 'Likes', 'Comments', 'Shares', 'Saves'],
      ...['Followers gained', 'Average watch time (seconds)'],
      'Percentage watched',
    ]
      .map(csvCell)
      .join(','),
    ...videos.flatMap((video) =>
      (video.numbers.length > 0
        ? video.numbers
        : [{ ...noNumbers, day: '' }]
      ).map((numbers) =>
        [
          ...[
            video.title,
            video.platform,
            video.day,
            video.url,
            video.hook,
            video.framework,
            video.purpose ? purposeLabels[video.purpose] : '',
          ].map(csvCell),
          number(video.seconds),
          csvCell(video.verdict ? verdictLabels[video.verdict] : ''),
          numbers.day,
          // Plain numbers, so a minus isn't taken for a formula.
          ...metrics.map((metric) => number(numbers[metric])),
        ].join(','),
      ),
    ),
  ].join('\n');
};
