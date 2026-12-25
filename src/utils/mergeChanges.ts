type Fields = Record<string, unknown>;

const isFields = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Same content, whatever order the database returned the fields in. */
export const isSame = (a: unknown, b: unknown): boolean => {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, at) => isSame(item, b[at]));
  }
  if (!isFields(a) || !isFields(b)) return false;
  const names = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...names].every((name) => isSame(a[name], b[name]));
};

type Item = Fields & { id: string };
const isItems = (value: unknown): value is Item[] =>
  Array.isArray(value) &&
  value.every((item) => isFields(item) && typeof item.id === 'string');
const byId = (items: Item[]): Fields =>
  Object.fromEntries(items.map((item) => [item.id, item]));

/**
 * Brings together two changes to the same thing, made in two places at once.
 * Only what one side really changed counts, field by field and item by item. For
 * the same field `mine` wins. What one side deleted and the other changed stays.
 */
export const mergeChanges = <T>(base: T, mine: T, theirs: T): T =>
  merge(base, mine, theirs) as T;

/**
 * The same for one text, line by line. Where both changed the same lines, both
 * stay, theirs first: a line too many is easy to delete, a lost one is gone.
 */
export const mergeText = (
  base: string,
  mine: string,
  theirs: string,
): string => {
  if (mine === base) return theirs;
  if (theirs === base || mine === theirs) return mine;
  const from = base.split('\n');
  /** Which lines were replaced, and with what. */
  const changeIn = (text: string) => {
    const to = text.split('\n');
    const most = Math.min(from.length, to.length);
    let start = 0;
    while (start < most && from[start] === to[start]) start += 1;
    let after = 0;
    while (after < most - start && from.at(-1 - after) === to.at(-1 - after)) {
      after += 1;
    }
    return {
      start,
      end: from.length - after,
      lines: to.slice(start, to.length - after),
    };
  };
  const [here, there] = [changeIn(mine), changeIn(theirs)];
  if (there.end <= here.start || here.end <= there.start) {
    const [first, second] =
      there.end <= here.start ? [there, here] : [here, there];
    return [
      ...from.slice(0, first.start),
      ...first.lines,
      ...from.slice(first.end, second.start),
      ...second.lines,
      ...from.slice(second.end),
    ].join('\n');
  }
  const start = Math.min(here.start, there.start);
  const end = Math.max(here.end, there.end);
  const whole = (change: typeof here): string[] => [
    ...from.slice(start, change.start),
    ...change.lines,
    ...from.slice(change.end, end),
  ];
  const mineThere = whole(here);
  return [
    ...from.slice(0, start),
    ...whole(there),
    ...(mineThere.some((line) => line.trim()) ? mineThere : []),
    ...from.slice(end),
  ].join('\n');
};

const merge = (base: unknown, mine: unknown, theirs: unknown): unknown => {
  if (isSame(mine, base)) return theirs;
  if (isSame(theirs, base) || isSame(mine, theirs)) return mine;
  if (isItems(mine) && isItems(theirs)) {
    const merged = merge(
      byId(isItems(base) ? base : []),
      byId(mine),
      byId(theirs),
    ) as Fields;
    // Mine in my order, then what was added over there.
    const ids = new Set([...mine, ...theirs].map(({ id }) => id));
    return [...ids].flatMap((id) => merged[id] ?? []);
  }
  if (isFields(mine) && isFields(theirs)) {
    const from = isFields(base) ? base : {};
    const names = new Set([...Object.keys(mine), ...Object.keys(theirs)]);
    return Object.fromEntries(
      [...names].flatMap((name) => {
        const value = merge(from[name], mine[name], theirs[name]);
        return value === undefined ? [] : [[name, value]];
      }),
    );
  }
  return mine === undefined ? theirs : mine;
};
