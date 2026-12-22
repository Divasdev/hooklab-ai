import { purposeLabels, statusLabels } from '../data/studio';
import { addDays } from './dates';
import type { WeekPlan } from './workspace';

const escapeIcs = (value: string): string =>
  value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/([,;])/g, '\\$1');

/** Calendar lines may hold 75 bytes; Hindi letters take three each. */
const foldLine = (line: string): string => {
  const encoder = new TextEncoder();
  const lines: string[] = [];
  let current = '';
  let size = 0;
  for (const letter of line) {
    const bytes = encoder.encode(letter).length;
    if (size + bytes > 73) {
      lines.push(current);
      current = ' ';
      size = 1;
    }
    current += letter;
    size += bytes;
  }
  return [...lines, current].join('\r\n');
};

const describe = (video: WeekPlan['videos'][number]): string =>
  [
    video.angle,
    `First line: ${video.hook}`,
    ...(video.fill_in ? [`You add: ${video.fill_in}`] : []),
    'Shots:',
    ...video.shots.map((shot) => `- ${shot}`),
  ].join('\n');

/** One all-day entry per video, for Google, Apple and Outlook calendars. */
export const buildWeekIcs = (
  plan: WeekPlan,
  now: Date = new Date(),
): string => {
  const compact = (day: string): string => day.replace(/-/g, '');
  const stamp = now.toISOString().replace(/[-:]|\.\d{3}/g, '');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//HookLab.AI//Weekly plan//EN',
    ...plan.videos.flatMap((video) => [
      'BEGIN:VEVENT',
      `UID:${video.id}@hooklab`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${compact(video.day)}`,
      `DTEND;VALUE=DATE:${compact(addDays(video.day, 1))}`,
      `SUMMARY:${escapeIcs(video.title)}`,
      `DESCRIPTION:${escapeIcs(describe(video))}`,
      'END:VEVENT',
    ]),
    'END:VCALENDAR',
    '',
  ]
    .map(foldLine)
    .join('\r\n');
};

const csvCell = (value: string): string =>
  `"${(/^[=+@\-\t\r]/.test(value) ? `'${value}` : value).replace(/"/g, '""')}"`;

export const buildWeekCsv = (plan: WeekPlan): string =>
  [
    [
      'Date',
      'Status',
      'Purpose',
      'Title',
      'First line',
      'Angle',
      'Shots',
      'You add',
    ],
    ...plan.videos.map((video) => [
      video.day,
      statusLabels[video.status],
      purposeLabels[video.purpose],
      video.title,
      video.hook,
      video.angle,
      video.shots.join('\n'),
      video.fill_in ?? '',
    ]),
  ]
    .map((row) => row.map(csvCell).join(','))
    .join('\n');
