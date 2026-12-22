/** Calendar days in the creator's own time zone, as "2026-12-22". */
export const toDay = (date: Date = new Date()): string =>
  [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');

export const isDay = (value: unknown): value is string =>
  typeof value === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  // 31 February would quietly become 3 March.
  toDay(fromDay(value)) === value;

/** Noon, so a clock change can never move the day. */
export const fromDay = (day: string): Date => {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(year, month - 1, date, 12);
};

export const addDays = (day: string, count: number): string => {
  const date = fromDay(day);
  date.setDate(date.getDate() + count);
  return toDay(date);
};

export const daysBetween = (from: string, to: string): number =>
  Math.round((fromDay(to).getTime() - fromDay(from).getTime()) / 86_400_000);

export const formatDay = (day: string): string =>
  fromDay(day).toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });

/** "today", "yesterday", "in 3 days", "12 Nov". */
export const describeDay = (day: string, today: string = toDay()): string => {
  const distance = daysBetween(today, day);
  if (distance === 0) return 'today';
  if (distance === 1) return 'tomorrow';
  if (distance === -1) return 'yesterday';
  if (distance > 1 && distance < 7) return `in ${distance} days`;
  if (distance < -1 && distance > -7) return `${-distance} days ago`;
  return fromDay(day).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });
};
