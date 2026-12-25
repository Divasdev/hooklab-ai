import {
  ownSource,
  researchLimits,
  sourceKinds,
  type FactCheck,
  type ReadPage,
  type ResearchPlace,
  type ResearchSource,
  type SentSource,
  type SourceKind,
} from '../types/research';
import { fromDay, isDay, toDay } from './dates';
import { mergeChanges, mergeText } from './mergeChanges';
import { createId } from './localStore';

/** Research notes without a screen: reading what is stored, and what is sent. */

type Fields = Record<string, unknown>;
const isRecord = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const cut = (value: unknown, max: number): string =>
  typeof value === 'string' ? value.slice(0, max) : '';

/** A link that can be opened, or "". Only https, so a link never runs a script. */
export const cleanLink = (value: unknown): string => {
  const text = cut(value, researchLimits.url + 1).trim();
  if (!text || text.length > researchLimits.url) return '';
  // People paste "example.com/page" as often as the whole address.
  const full = /^[a-z][a-z\d+.-]*:/i.test(text) ? text : `https://${text}`;
  try {
    const url = new URL(full);
    return url.protocol === 'https:' &&
      url.hostname.includes('.') &&
      !url.username &&
      !url.password &&
      url.href.length <= researchLimits.url
      ? url.href
      : '';
  } catch {
    return '';
  }
};

export const hostOf = (url: string): string => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
};

const parsePlace = (value: unknown): ResearchPlace | null => {
  if (!isRecord(value)) return null;
  const id = cut(value.id, researchLimits.topic).trim();
  const type = (['project', 'script', 'topic'] as const).find(
    (name) => name === value.type,
  );
  return type && id ? { type, id } : null;
};

/** Keeps what is valid. Null when nothing useful is left. */
export const parseSource = (value: unknown): ResearchSource | null => {
  if (!isRecord(value)) return null;
  const place = parsePlace(value.place);
  const kind = sourceKinds.find((name) => name === value.kind);
  if (!place || !kind) return null;
  const title = cut(value.title, researchLimits.title).trim();
  const url = cleanLink(value.url);
  const text = kind === 'link' ? '' : cut(value.text, researchLimits.text);
  if (kind === 'link' ? !url : !text.trim()) return null;
  // Words from a source that nobody can name are only a note.
  const isNamed = Boolean(url || title);
  const read = isRecord(value.read) ? value.read : null;
  return {
    id: cut(value.id, 80) || createId(),
    place,
    kind: kind === 'excerpt' && !isNamed ? 'note' : kind,
    title,
    url,
    text,
    sourceDay: isDay(value.sourceDay) ? value.sourceDay : null,
    readDay: isDay(value.readDay) ? value.readDay : null,
    read:
      kind === 'excerpt' &&
      url &&
      read &&
      typeof read.readAt === 'string' &&
      Number.isFinite(Date.parse(read.readAt)) &&
      typeof read.proof === 'string' &&
      read.proof.length >= 20 &&
      read.proof.length <= 200
        ? { readAt: read.readAt, proof: read.proof }
        : null,
    createdAt:
      typeof value.createdAt === 'number' && Number.isFinite(value.createdAt)
        ? value.createdAt
        : 0,
  };
};

export type SourceFields = Pick<
  ResearchSource,
  'kind' | 'title' | 'url' | 'text' | 'sourceDay' | 'readDay'
>;

export const newSource = (
  place: ResearchPlace,
  fields: SourceFields,
): ResearchSource => ({
  ...fields,
  id: createId(),
  place,
  read: null,
  createdAt: Date.now(),
});

export const sourceFromPage = (
  place: ResearchPlace,
  page: ReadPage,
): ResearchSource => ({
  id: createId(),
  place,
  kind: 'excerpt',
  title: page.title || hostOf(page.url),
  url: page.url,
  text: page.text,
  sourceDay: page.sourceDay,
  readDay: toDay(new Date(page.readAt)),
  read: { readAt: page.readAt, proof: page.proof },
  createdAt: Date.now(),
});

/** Text or an address that was changed is no longer what HookLab read. */
export const changeSource = (
  source: ResearchSource,
  fields: SourceFields,
): ResearchSource => ({
  ...source,
  ...fields,
  read:
    fields.kind === source.kind &&
    fields.text === source.text &&
    fields.url === source.url
      ? source.read
      : null,
});

/**
 * One change to a source on top of another one, made meanwhile. Of a text both
 * versions stay; it only counts as read while it is what was read.
 */
export const mergeSource = (
  seen: ResearchSource,
  mine: ResearchSource,
  theirs: ResearchSource,
): ResearchSource => {
  const text = mergeText(seen.text, mine.text, theirs.text);
  const merged = { ...mergeChanges(seen, mine, theirs), text };
  const isSameAs = (source: ResearchSource): boolean =>
    source.kind === merged.kind &&
    source.url === merged.url &&
    source.text === text;
  return {
    ...merged,
    read: [mine, theirs].find(isSameAs)?.read ?? null,
  };
};

export type SourceErrors = Partial<Record<'title' | 'url' | 'text', string>>;

/** What a form holds, checked and tidied. `link` is what was typed. */
export const checkSource = (
  form: Omit<SourceFields, 'url'> & { link: string },
): { ok: true; fields: SourceFields } | { ok: false; errors: SourceErrors } => {
  const { link, ...rest } = form;
  const url = cleanLink(link);
  const errors: SourceErrors = {};
  if (link.trim() && !url) {
    errors.url = 'This has to be a web address that starts with https://.';
  } else if (form.kind === 'link' && !url) {
    errors.url = 'Paste the address of the page.';
  }
  if (form.kind !== 'link' && !form.text.trim()) {
    errors.text =
      form.kind === 'note'
        ? 'Write what you know.'
        : 'Paste the words from the source.';
  }
  if (form.kind === 'excerpt' && !form.title.trim() && !url && !errors.url) {
    errors.title = 'Say where these words are from, or add the link.';
  }
  return Object.keys(errors).length > 0
    ? { ok: false, errors }
    : {
        ok: true,
        fields: {
          ...rest,
          title: form.title.trim(),
          url,
          text: form.kind === 'link' ? '' : form.text.trim(),
        },
      };
};

export const samePlace = (a: ResearchPlace, b: ResearchPlace): boolean =>
  a.type === b.type &&
  (a.type === 'topic'
    ? a.id.trim().toLowerCase() === b.id.trim().toLowerCase()
    : a.id === b.id);

/** What to call it: its title, the site, or its first words. */
export const sourceName = (
  source: Pick<ResearchSource, 'title' | 'url' | 'text'>,
): string => {
  const start = source.text.trim().split('\n')[0] ?? '';
  return (
    source.title ||
    hostOf(source.url) ||
    (start.length > 60 ? `${start.slice(0, 59).trimEnd()}…` : start)
  );
};

export const newestFirst = (sources: ResearchSource[]): ResearchSource[] =>
  [...sources].sort(
    (a, b) => b.createdAt - a.createdAt || a.id.localeCompare(b.id),
  );

/**
 * What goes along with a question. Links nobody has read have nothing to give,
 * and what doesn't fit is counted, so the page can say so.
 */
export const pickSources = (
  sources: ResearchSource[],
): { sent: SentSource[]; links: number; leftOut: number } => {
  const readable = newestFirst(sources).filter(({ kind }) => kind !== 'link');
  const sent: SentSource[] = [];
  let room: number = researchLimits.sentText;
  for (const source of readable) {
    // Half a source could be quoted wrongly, so it goes whole or not at all.
    if (sent.length >= researchLimits.sent || source.text.length > room) {
      continue;
    }
    room -= source.text.length;
    const { id, title, url, text, sourceDay, read, kind } = source;
    sent.push({
      ...{ id, title, url, text, sourceDay, read },
      isNote: kind === 'note',
    });
  }
  return {
    sent,
    links: sources.length - readable.length,
    leftOut: readable.length - sent.length,
  };
};

export const kindLabels: Record<SourceKind, string> = {
  note: 'My own note',
  excerpt: 'Text from a source',
  link: 'Only a link',
};

/** How many statements a source backs, contradicts or leaves open. */
export const countFacts = (
  facts: FactCheck[],
): { backed: number; differs: number; open: number } => ({
  backed: facts.filter(({ source, differs }) => source && !differs).length,
  differs: facts.filter(({ differs }) => differs).length,
  open: facts.filter(({ source }) => !source).length,
});

/** "26 Dec 2026". A source can be years old, so the year is always there. */
export const longDay = (day: string): string =>
  fromDay(day).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

/** Adds what a source is called now, so the citation still reads well later. */
export const nameSources = <T extends FactCheck>(
  facts: T[],
  sources: Array<Pick<SentSource, 'id' | 'title' | 'url' | 'text'>>,
): Array<T & { from?: string; url?: string }> =>
  facts.map((fact) => {
    if (!fact.source || fact.source === ownSource) return fact;
    const source = sources.find(({ id }) => id === fact.source);
    // A source that wasn't sent can't back anything.
    if (!source) return { ...fact, source: null };
    return {
      ...fact,
      // A note without a name would only repeat its own words here.
      from: source.title || hostOf(source.url) || 'your own note',
      ...(source.url ? { url: source.url } : {}),
    };
  });
