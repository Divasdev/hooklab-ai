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
