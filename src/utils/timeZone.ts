import { addDays, isDay } from './dates';

/** Time zones without a library: the browser knows every one of them. */

const formats = new Map<string, Intl.DateTimeFormat>();
const formatFor = (zone: string): Intl.DateTimeFormat => {
  const known = formats.get(zone);
  if (known) return known;
  const format = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
  formats.set(zone, format);
  return format;
};

export const isZone = (value: unknown): value is string => {
  if (typeof value !== 'string' || !/^[A-Za-z][\w+/-]{0,63}$/.test(value)) {
    return false;
  }
  try {
    formatFor(value);
    return true;
  } catch {
    return false;
  }
};

export const isTime = (value: unknown): value is string =>
  typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

export const deviceZone = (): string => {
  const zone = new Intl.DateTimeFormat().resolvedOptions().timeZone;
  return isZone(zone) ? zone : 'UTC';
};

/** What a clock and a calendar on the wall show there at this moment. */
export const wallAt = (
  moment: number,
  zone: string,
): { day: string; time: string } => {
  const parts = Object.fromEntries(
    formatFor(zone)
      .formatToParts(moment)
      .map(({ type, value }) => [type, value]),
  );
  return {
    day: `${parts.year.padStart(4, '0')}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}`,
  };
};

const asUtc = (day: string, time: string): number =>
  Date.parse(`${day}T${time}:00Z`);

/**
 * The moment a wall clock there shows this day and time. When the clocks go
 * forward a time can be missing: then it is that much later. When they go back
 * a time comes twice: then it is the first.
 */
export const momentOf = (day: string, time: string, zone: string): number => {
  const wanted = asUtc(day, time);
  const offsetAt = (moment: number): number => {
    const wall = wallAt(moment, zone);
    return asUtc(wall.day, wall.time) - Math.floor(moment / 60_000) * 60_000;
  };
  // The offset a day earlier and later: around a change these are both sides.
  const before = offsetAt(wanted - 86_400_000);
  const after = offsetAt(wanted + 86_400_000);
  const fits = [wanted - before, wanted - after].filter(
    (moment) => offsetAt(moment) === wanted - moment,
  );
  return fits.length > 0 ? Math.min(...fits) : wanted - before;
};

export const todayIn = (zone: string, now: number = Date.now()): string =>
  wallAt(now, zone).day;

/** "6:30 pm" */
export const formatTime = (time: string): string => {
  const [hour, minute] = time.split(':').map(Number);
  const shown = hour % 12 === 0 ? 12 : hour % 12;
  return `${shown}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'am' : 'pm'}`;
};

/** Browsers still use the old names of some places. */
const newNames: Readonly<Record<string, string>> = {
  Asmera: 'Asmara',
  Calcutta: 'Kolkata',
  Dacca: 'Dhaka',
  Faeroe: 'Faroe',
  Godthab: 'Nuuk',
  Katmandu: 'Kathmandu',
  Kiev: 'Kyiv',
  Macao: 'Macau',
  Ponape: 'Pohnpei',
  Rangoon: 'Yangon',
  Saigon: 'Ho Chi Minh City',
  Thimbu: 'Thimphu',
  Truk: 'Chuuk',
  Ulan_Bator: 'Ulaanbaatar',
};
const placeName = (part: string): string =>
  newNames[part] ?? part.replace(/_/g, ' ');

/** "Asia/Kolkata" as "Kolkata", "America/Argentina/Salta" as "Salta". */
export const zoneName = (zone: string): string =>
  placeName(zone.split('/').pop() ?? zone);

/** "Asia", and "Kolkata" or "Salta, Argentina" in it. */
export const zoneParts = (zone: string): { region: string; place: string } => {
  const [region, ...rest] = zone.split('/');
  return rest.length > 0
    ? { region, place: rest.reverse().map(placeName).join(', ') }
    : { region: 'Other', place: placeName(region) };
};

/** One device says Asia/Calcutta and another Asia/Kolkata. */
export const isSameZone = (one: string, other: string): boolean => {
  const [a, b] = [zoneParts(one), zoneParts(other)];
  return a.region === b.region && a.place === b.place;
};

/** Every zone once, under the name `chosen` has when that is one of them. */
export const allZones = (chosen: string | null = null): string[] => {
  const { supportedValuesOf } = Intl as typeof Intl & {
    supportedValuesOf?: (key: 'timeZone') => string[];
  };
  const zones = new Map<string, string>();
  for (const zone of [
    ...(chosen ? [chosen] : []),
    deviceZone(),
    ...(supportedValuesOf?.('timeZone') ?? []),
    'UTC',
  ]) {
    const { region, place } = zoneParts(zone);
    const name = `${region}/${place}`;
    if (!zones.has(name)) zones.set(name, zone);
  }
  return [...zones]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, zone]) => zone);
};

const monday = (day: string): string => {
  const [year, month, date] = day.split('-').map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, date)).getUTCDay();
  return addDays(day, -((weekday + 6) % 7));
};

/** The seven days of the week around `day`, from Monday. */
export const weekOf = (day: string): string[] =>
  Array.from({ length: 7 }, (_, index) => addDays(monday(day), index));

/** The whole weeks that show the month of `day`, 28 to 42 days. */
export const monthOf = (day: string): string[] => {
  const first = `${day.slice(0, 7)}-01`;
  const start = monday(first);
  const days: string[] = [];
  for (let at = start; days.length < 42; at = addDays(at, 1)) {
    if (days.length % 7 === 0 && at.slice(0, 7) > day.slice(0, 7)) break;
    days.push(at);
  }
  return days;
};

/** The same date a month on; the 31st becomes the last day of a short month. */
export const addMonths = (day: string, count: number): string => {
  const [year, month, date] = day.split('-').map(Number);
  const target = new Date(Date.UTC(year, month - 1 + count, 1, 12));
  const prefix = target.toISOString().slice(0, 7);
  for (let last = date; last > 27; last -= 1) {
    const wanted = `${prefix}-${String(last).padStart(2, '0')}`;
    if (isDay(wanted)) return wanted;
  }
  return `${prefix}-${String(date).padStart(2, '0')}`;
};
