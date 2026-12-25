import {
  kitLimits,
  type KitItems,
  type KitNumber,
  type KitPost,
  type KitText,
  type MediaKit,
} from '../types/mediaKit';
import type { CreatorDna } from '../types/account';
import { fromDay, isDay } from './dates';
import { isRecord } from './scripts';

// --- Reading what was stored ----------------------------------------------------

const cut = (value: unknown, limit: number): string =>
  typeof value === 'string' ? value.slice(0, limit) : '';
const readText = (value: unknown, limit: number): KitText => {
  const field = isRecord(value) ? value : {};
  return { text: cut(field.text, limit), approved: field.approved === true };
};
const readItems = (value: unknown): KitItems => {
  const field = isRecord(value) ? value : {};
  return {
    items: (Array.isArray(field.items) ? field.items : [])
      .map((item) => cut(item, kitLimits.item).trim())
      .filter(Boolean)
      .slice(0, kitLimits.items),
    approved: field.approved === true,
  };
};
const readRows = <T>(
  value: unknown,
  limit: number,
  read: (row: Record<string, unknown>, id: string) => T,
): T[] => {
  const seen = new Set<string>();
  return (Array.isArray(value) ? value : [])
    .flatMap((row: unknown) => {
      if (!isRecord(row) || typeof row.id !== 'string' || !row.id) return [];
      if (seen.has(row.id)) return [];
      seen.add(row.id);
      return [read(row, row.id.slice(0, 80))];
    })
    .slice(0, limit);
};

/** Anything that isn't clearly approved counts as not approved. */
export const parseMediaKit = (value: unknown): MediaKit => {
  const kit = isRecord(value) ? value : {};
  return {
    name: readText(kit.name, kitLimits.name),
    bio: readText(kit.bio, kitLimits.bio),
    audience: readText(kit.audience, kitLimits.audience),
    contact: readText(kit.contact, kitLimits.contact),
    topics: readItems(kit.topics),
    platforms: readItems(kit.platforms),
    numbers: readRows(kit.numbers, kitLimits.numbers, (row, id) => ({
      id,
      label: cut(row.label, kitLimits.numberLabel),
      value: cut(row.value, kitLimits.numberValue),
      day: isDay(row.day) ? row.day : null,
      approved: row.approved === true,
    })),
    posts: readRows(kit.posts, kitLimits.posts, (row, id) => ({
      id,
      title: cut(row.title, kitLimits.postTitle),
      link: cut(row.link, kitLimits.postLink),
      approved: row.approved === true,
    })),
  };
};

/** The first kit: what Creator DNA knows, with nothing approved. */
export const kitFromDna = (dna: CreatorDna, email: string): MediaKit =>
  parseMediaKit({
    name: { text: dna.creator_name },
    bio: { text: dna.bio },
    audience: { text: dna.target_audience },
    contact: { text: email },
    topics: {
      items: [
        ...new Set([dna.niche, ...dna.sub_niches, ...dna.content_pillars]),
      ],
    },
    platforms: { items: dna.preferred_platforms },
  });

// --- What may leave --------------------------------------------------------------

export const isWebLink = (link: string): boolean => {
  try {
    return /^https?:$/.test(new URL(link.trim()).protocol);
  } catch {
    return false;
  }
};

/** A number means nothing without what it counts and when that was. */
export const isNumberReady = ({ label, value, day }: KitNumber): boolean =>
  Boolean(label.trim() && value.trim() && day);
export const isPostReady = ({ title, link }: KitPost): boolean =>
  Boolean(title.trim() && isWebLink(link));

/**
 * A tick is for what stood there. Emptying a part takes its tick off, so new
 * words in the same place have to be approved again.
 */
export const dropEmptyTicks = (kit: MediaKit): MediaKit => {
  const text = (field: KitText): KitText =>
    field.approved && !field.text.trim()
      ? { ...field, approved: false }
      : field;
  const items = (field: KitItems): KitItems =>
    field.approved && field.items.length === 0
      ? { ...field, approved: false }
      : field;
  return {
    name: text(kit.name),
    bio: text(kit.bio),
    audience: text(kit.audience),
    contact: text(kit.contact),
    topics: items(kit.topics),
    platforms: items(kit.platforms),
    numbers: kit.numbers.map((number) =>
      number.approved && !isNumberReady(number)
        ? { ...number, approved: false }
        : number,
    ),
    posts: kit.posts.map((post) =>
      post.approved && !isPostReady(post) ? { ...post, approved: false } : post,
    ),
  };
};

export interface KitLine {
  text: string;
  link?: string;
}
export interface KitPage {
  title: string;
  blocks: Array<{ heading: string; lines: KitLine[] }>;
}

const fullDay = (day: string): string =>
  fromDay(day).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
const contactLink = (contact: string): string | undefined =>
  /^[^\s@,;:<>"]+@[^\s@,;:<>"]+\.[^\s@,;:<>"]+$/.test(contact)
    ? `mailto:${contact}`
    : isWebLink(contact)
      ? contact
      : undefined;

/**
 * The kit as brands get it: the approved parts and nothing else. The preview,
 * the printed page and both files are made from this and from nothing else.
 */
export const kitPage = (kit: MediaKit): KitPage => {
  const text = ({ text: words, approved }: KitText): string =>
    approved ? words.trim() : '';
  const items = ({ items: list, approved }: KitItems): string =>
    approved ? list.join(', ') : '';
  const contact = text(kit.contact);
  const blocks: KitPage['blocks'] = [
    { heading: 'About', lines: [{ text: text(kit.bio) }] },
    { heading: 'Topics', lines: [{ text: items(kit.topics) }] },
    { heading: 'Platforms', lines: [{ text: items(kit.platforms) }] },
    { heading: 'Audience', lines: [{ text: text(kit.audience) }] },
    {
      heading: 'Numbers',
      lines: kit.numbers
        .filter((number) => number.approved && isNumberReady(number))
        .map(({ label, value, day }) => ({
          text: `${label.trim()}: ${value.trim()} (${fullDay(day ?? '')})`,
        })),
    },
    {
      heading: 'Example posts',
      lines: kit.posts
        .filter((post) => post.approved && isPostReady(post))
        .map(({ title, link }) => ({ text: title.trim(), link: link.trim() })),
    },
    {
      heading: 'Contact',
      lines: [{ text: contact, link: contactLink(contact) }],
    },
  ];
  return {
    title: text(kit.name) || 'Media kit',
    blocks: blocks
      .map(({ heading, lines }) => ({
        heading,
        lines: lines.filter((line) => line.text),
      }))
      .filter(({ lines }) => lines.length > 0),
  };
};

/** Whether there is anything to give to a brand. */
export const hasContent = (kit: MediaKit): boolean =>
  kitPage(kit).blocks.length > 0 ||
  (kit.name.approved && kit.name.text.trim() !== '');

export const kitText = ({ title, blocks }: KitPage): string =>
  [
    title,
    ...blocks.map(({ heading, lines }) =>
      [
        heading,
        ...lines.map(({ text, link }) =>
          link && !link.startsWith('mailto:') && link !== text
            ? `${text}: ${link}`
            : text,
        ),
      ].join('\n'),
    ),
  ].join('\n\n') + '\n';

const escape = (text: string): string =>
  text.replace(
    /[&<>"']/g,
    (sign) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        sign
      ] ?? sign,
  );

/** One file that opens anywhere: no scripts, nothing loaded from elsewhere. */
export const kitHtml = ({ title, blocks }: KitPage): string => {
  const line = ({ text, link }: KitLine): string =>
    link ? `<a href="${escape(link)}">${escape(text)}</a>` : escape(text);
  const body = blocks
    .map(({ heading, lines }) => {
      const content =
        lines.length > 1 || heading === 'Numbers' || heading === 'Example posts'
          ? `<ul>\n${lines.map((item) => `<li>${line(item)}</li>`).join('\n')}\n</ul>`
          : `<p>${line(lines[0])}</p>`;
      return `<h2>${escape(heading)}</h2>\n${content}`;
    })
    .join('\n');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)}</title>
<style>
body { max-width: 42rem; margin: 0 auto; padding: 2.5rem 1.25rem; background: #fff; color: #1a1a1a; font: 1rem/1.6 system-ui, sans-serif; overflow-wrap: anywhere; }
h1 { margin: 0; font-size: 2rem; line-height: 1.2; }
h2 { margin: 1.75rem 0 0.25rem; font-size: 1.05rem; }
p { margin: 0; white-space: pre-wrap; }
ul { margin: 0; padding-left: 1.2rem; }
a { color: #0b57a4; }
@media print { body { padding: 0; } h2 { break-after: avoid; } }
</style>
</head>
<body>
<h1>${escape(title)}</h1>
${body}
</body>
</html>
`;
};
