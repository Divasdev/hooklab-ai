import { entryStatusLabels, purposeLabels } from '../data/studio';
import type { PlanEntry } from '../types/calendar';
import { addDays } from './dates';
import { minutesFor, placeOf } from './planEntries';
import { momentOf } from './timeZone';

/** The calendar as files other programs can read. */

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

const describe = (entry: PlanEntry): string =>
  [
    entry.platform,
    entry.idea?.angle,
    entry.idea?.hook && `First line: ${entry.idea.hook}`,
    entry.idea?.fill_in && `You add: ${entry.idea.fill_in}`,
    ...(entry.idea?.shots.length
      ? ['Shots:', ...entry.idea.shots.map((shot) => `- ${shot}`)]
      : []),
    entry.notes,
  ]
    .filter(Boolean)
    .join('\n');

/**
 * Entries copied from the old week plan keep the name they were exported with.
 * An id can hold a title, so letters a calendar may refuse become their code.
 */
const uidOf = ({ id }: PlanEntry): string =>
  `${Array.from(id.replace(/^week:/, ''), (letter) =>
    /[\w:-]/.test(letter) ? letter : letter.codePointAt(0)?.toString(16),
  ).join('')}@hooklab`;

const compact = (day: string): string => day.replace(/-/g, '');
const stampOf = (moment: number): string =>
  new Date(moment).toISOString().replace(/[-:]|\.\d{3}/g, '');
const allDay = (day: string): string[] => [
  `DTSTART;VALUE=DATE:${compact(day)}`,
  `DTEND;VALUE=DATE:${compact(addDays(day, 1))}`,
  // A day with a video to post is not a day without time for anything else.
  'TRANSP:TRANSPARENT',
];

/**
 * For Google, Apple and Outlook calendars. A video with a time is one moment;
 * without one it takes the whole day, wherever the calendar is opened. Opening
 * a newer file updates the same events instead of adding them again.
 */
export const buildCalendarIcs = (
  entries: readonly PlanEntry[],
  now: Date = new Date(),
): string => {
  const stamp = stampOf(now.getTime());
  // Goes up with every export, which is how calendars know what is newer.
  const sequence = Math.max(
    0,
    Math.floor((now.getTime() - Date.UTC(2026, 0, 1)) / 60_000),
  );
  const event = (
    uid: string,
    when: string[],
    title: string,
    text: string,
    isSure: boolean,
  ): string[] => [
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${stamp}`,
    `SEQUENCE:${sequence}`,
    ...when,
    `SUMMARY:${escapeIcs(title)}`,
    ...(text ? [`DESCRIPTION:${escapeIcs(text)}`] : []),
    `STATUS:${isSure ? 'CONFIRMED' : 'TENTATIVE'}`,
    'END:VEVENT',
  ];

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//HookLab.AI//Plan//EN',
    ...entries.flatMap((entry) => {
      const { day, time, zone, filmDay, status } = entry;
      const isSure = status !== 'draft';
      return [
        ...(day
          ? event(
              uidOf(entry),
              time && zone
                ? [
                    `DTSTART:${stampOf(momentOf(day, time, zone))}`,
                    'DURATION:PT15M',
                  ]
                : allDay(day),
              `Post: ${entry.title}`,
              describe(entry),
              isSure,
            )
          : []),
        ...(filmDay && status !== 'filmed' && status !== 'posted'
          ? event(
              `film-${uidOf(entry)}`,
              allDay(filmDay),
              `Film: ${entry.title}`,
              [`About ${minutesFor(entry)} minutes`, describe(entry)].join(
                '\n',
              ),
              isSure,
            )
          : []),
      ];
    }),
    'END:VCALENDAR',
    '',
  ]
    .map(foldLine)
    .join('\r\n');
};

/** A cell a spreadsheet would run as a formula is made plain text. */
export const csvCell = (value: string): string =>
  `"${(/^[=+@\-\t\r]/.test(value) ? `'${value}` : value).replace(/"/g, '""')}"`;

/** Days and times are written as the calendar shows them, in its time zone. */
export const buildCalendarCsv = (
  entries: readonly PlanEntry[],
  zone: string,
  projectNames: ReadonlyMap<string, string> = new Map(),
): string =>
  [
    [
      'Date',
      'Time',
      'Time zone',
      'Status',
      'Platform',
      'Purpose',
      'Title',
      'First line',
      'Angle',
      'Shots',
      'You add',
      'Film on',
      'Filming minutes',
      'Project',
      'Notes',
    ],
    ...entries.map((entry) => {
      const place = placeOf(entry, zone);
      return [
        place.day ?? '',
        place.time ?? '',
        place.time ? zone : '',
        entryStatusLabels[entry.status],
        entry.platform ?? '',
        entry.purpose ? purposeLabels[entry.purpose] : '',
        entry.title,
        entry.idea?.hook ?? '',
        entry.idea?.angle ?? '',
        entry.idea?.shots.join('\n') ?? '',
        entry.idea?.fill_in ?? '',
        entry.filmDay ?? '',
        entry.filmMinutes ? String(entry.filmMinutes) : '',
        projectNames.get(entry.projectId ?? '') ?? '',
        entry.notes,
      ];
    }),
  ]
    .map((row) => row.map(csvCell).join(','))
    .join('\n');
