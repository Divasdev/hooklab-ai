import { researchLimits } from '../types/research.js';

/**
 * The readable text of a web page. The page can be hostile, so this walks through
 * it once and never searches the same part twice: a page made to be slow isn't.
 * The result is plain text that is only ever shown or quoted, never run.
 */

/** Their content is code, decoration or navigation, not what the page says. */
const skipped = new Set([
  ...['script', 'style', 'noscript', 'template', 'svg', 'math', 'iframe'],
  ...['object', 'select', 'textarea', 'button', 'nav', 'footer'],
]);
/** Browsers read these as text up to the end tag, whatever is inside. */
const rawText = new Set(['script', 'style', 'textarea', 'title', 'noscript']);
const blocks = new Set([
  ...['p', 'div', 'section', 'article', 'main', 'header', 'aside', 'br', 'hr'],
  ...['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'dl', 'dt', 'dd'],
  ...['table', 'tr', 'blockquote', 'pre', 'figure', 'figcaption', 'address'],
]);

const namedEntities: Record<string, string> = {
  ...{ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' },
  ...{ ndash: '–', mdash: '—', hellip: '…', lsquo: '‘', rsquo: '’' },
  ...{ ldquo: '“', rdquo: '”', deg: '°', euro: '€', pound: '£', copy: '©' },
  ...{ reg: '®', trade: '™', times: '×', middot: '·', bull: '•', eacute: 'é' },
};

const fromCode = (code: number): string =>
  code > 31 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)
    ? String.fromCodePoint(code)
    : ' ';

const decode = (text: string): string =>
  text.replace(
    /&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z]{2,8}));/gi,
    (whole, decimal?: string, hex?: string, name?: string) =>
      decimal
        ? fromCode(Number(decimal))
        : hex
          ? fromCode(parseInt(hex, 16))
          : (namedEntities[name?.toLowerCase() ?? ''] ?? whole),
  );

/** Characters nobody can see could hide something from the person reading. */
const invisible =
  // eslint-disable-next-line no-control-regex
  /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u00ad\u200b\u200e\u200f\u202a-\u202e\u2060-\u206f\ufeff]|[\u{e0000}-\u{e007f}]/gu;

export const tidyText = (text: string): string =>
  text
    .replace(/\r\n?/g, '\n')
    .replace(invisible, '')
    .replace(/[^\S\n]+/g, ' ')
    .split('\n')
    .map((line) => line.trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .normalize('NFC')
    .trim();

const oneLine = (text: string, max: number): string =>
  tidyText(decode(text)).replace(/\s+/g, ' ').slice(0, max).trim();

/** Same length as the original, which full lower-casing doesn't promise. */
const lowerAscii = (text: string): string =>
  text.replace(/[A-Z]+/g, (part) => part.toLowerCase());

const attribute = (tag: string, name: string): string => {
  const at = new RegExp(
    `[\\s"']${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`,
    'i',
  ).exec(tag);
  return at?.[1] ?? at?.[2] ?? at?.[3] ?? '';
};

const toDay = (value: string): string | null => {
  const day = /^(\d{4}-\d{2}-\d{2})(?:$|[T\s])/.exec(value.trim())?.[1];
  if (!day) return null;
  const time = Date.parse(`${day}T00:00:00Z`);
  return Number.isFinite(time) &&
    new Date(time).toISOString().startsWith(day) &&
    Number(day.slice(0, 4)) >= 1900
    ? day
    : null;
};

const dateNames = [
  'article:published_time',
  'datepublished',
  'date',
  'dc.date',
  'dc.date.issued',
  'article:modified_time',
];

export interface PageText {
  title: string;
  text: string;
  sourceDay: string | null;
}

export const readHtml = (html: string): PageText => {
  const lower = lowerAscii(html);
  const parts: string[] = [];
  const dates = new Map<string, string>();
  let title = '';
  let shareTitle = '';
  let at = 0;
  /** Where the elements that are being left out began, innermost last. */
  const leftOut: string[] = [];
  const keep = (text: string): void => {
    if (leftOut.length === 0 && text) parts.push(text);
  };

  while (at < html.length) {
    const open = html.indexOf('<', at);
    if (open < 0) {
      keep(html.slice(at));
      break;
    }
    keep(html.slice(at, open));
    if (html.startsWith('<!--', open)) {
      const end = html.indexOf('-->', open + 4);
      if (end < 0) break;
      at = end + 3;
      continue;
    }
    const name = /^<(\/?)([a-z][a-z0-9]*)/.exec(lower.slice(open, open + 24));
    if (!name) {
      // "<" on its own is text, and "<!doctype" or "<?xml" is neither.
      if (/[!?]/.test(html[open + 1] ?? '')) {
        const end = html.indexOf('>', open);
        if (end < 0) break;
        at = end + 1;
      } else {
        keep('<');
        at = open + 1;
      }
      continue;
    }
    const end = html.indexOf('>', open);
    if (end < 0) break;
    const [, closing, element] = name;
    at = end + 1;

    if (closing) {
      const from = leftOut.lastIndexOf(element);
      if (from >= 0) leftOut.length = from;
      if (blocks.has(element)) keep('\n');
      continue;
    }
    // A tag is short. Only that much of it is looked at.
    const tag = html.slice(open, Math.min(end, open + 2000));
    if (element === 'meta') {
      const key = lowerAscii(
        attribute(tag, 'property') ||
          attribute(tag, 'name') ||
          attribute(tag, 'itemprop'),
      );
      const content = attribute(tag, 'content');
      if (key === 'og:title') shareTitle ||= content;
      if (dateNames.includes(key) && !dates.has(key)) dates.set(key, content);
    }
    if (element === 'time' && leftOut.length === 0 && !dates.has('time')) {
      dates.set('time', attribute(tag, 'datetime'));
    }
    if (rawText.has(element)) {
      const close = lower.indexOf(`</${element}`, at);
      if (element === 'title' && !title && leftOut.length === 0) {
        title = html.slice(at, close < 0 ? at + 500 : close);
      }
      // Without an end tag, everything after it belongs to it.
      if (close < 0) break;
      at = close;
      continue;
    }
    if (skipped.has(element) && !tag.endsWith('/')) leftOut.push(element);
    if (blocks.has(element)) keep('\n');
    // Cells of a table must not run into each other.
    if (element === 'td' || element === 'th') keep(' ');
  }

  const day = [...dateNames, 'time']
    .map((name) => toDay(dates.get(name) ?? ''))
    .find((found) => found !== null);
  return {
    title: oneLine(shareTitle || title, researchLimits.title),
    text: tidyText(decode(parts.join(''))),
    sourceDay: day ?? null,
  };
};

export const readPlainText = (text: string): PageText => ({
  title: '',
  text: tidyText(text),
  sourceDay: null,
});

/** Ends at a paragraph or a sentence when there is one near the limit. */
export const cutText = (
  text: string,
  max: number,
): { text: string; isCut: boolean } => {
  if (text.length <= max) return { text, isCut: false };
  const start = text.slice(0, max);
  const paragraph = start.lastIndexOf('\n');
  const sentence = Math.max(
    ...['. ', '! ', '? ', '। '].map((mark) => start.lastIndexOf(mark) + 1),
  );
  const at = [paragraph, sentence].find((place) => place > max * 0.7) ?? max;
  return { text: start.slice(0, at).trimEnd(), isCut: true };
};
