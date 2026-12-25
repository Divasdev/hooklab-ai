import { checklists, platformRules } from '../data/publishing';
import { languages, platforms, type Platform } from '../types/hooks';
import {
  notInTag,
  postLimits,
  postPieces,
  type CheckItem,
  type PieceDraft,
  type PostDraft,
  type PostPiece,
  type PostSlide,
  type PostSource,
  type PostVersion,
  type PublishContent,
  type PublishSet,
} from '../types/publishing';
import {
  scriptLengths,
  scriptLimits,
  type NewScript,
  type Script,
  type ScriptContent,
} from '../types/scripts';
import { isDay } from './dates';
import { createId } from './localStore';
import { hasNumber } from './numbers';
import { isRecord, markNumbers, newScene, parseBrief } from './scripts';
import { estimateSpeakSeconds } from './speakTime';

// --- Reading what was stored --------------------------------------------------

const cut = (value: unknown, max: number): string =>
  typeof value === 'string' ? value.slice(0, max) : '';
const lines = (value: unknown, count: number, max: number): string[] =>
  (Array.isArray(value) ? value : [])
    .map((item) => cut(item, max))
    .filter(Boolean)
    .slice(0, count);
const oneOf = <T>(allowed: readonly T[], value: unknown): T | undefined =>
  allowed.find((item) => item === value);

/** Keeps the first of each id: two items with one id would edit each other. */
const items = <T extends { id: string }>(
  value: unknown,
  count: number,
  parse: (item: Record<string, unknown>, id: string) => T | null,
): T[] => {
  const seen = new Set<string>();
  return (Array.isArray(value) ? value : [])
    .flatMap((item) => {
      if (!isRecord(item)) return [];
      const id = cut(item.id, 80) || createId();
      if (seen.has(id)) return [];
      seen.add(id);
      return parse(item, id) ?? [];
    })
    .slice(0, count);
};

/** Only a web address: it is opened from the page. */
export const readLink = (value: unknown): string => {
  const text = cut(value, postLimits.url).trim();
  if (!text) return '';
  try {
    const url = new URL(text);
    return url.protocol === 'https:' ? url.href : '';
  } catch {
    return '';
  }
};

export const parsePostVersion = (value: unknown): PostVersion | null => {
  if (!isRecord(value)) return null;
  const id = oneOf<Platform>(platforms, value.id);
  if (!id) return null;
  const posted = isRecord(value.posted) ? value.posted : null;
  return {
    id,
    madeFrom: Object.fromEntries(
      postPieces.flatMap((piece) => {
        const mark = isRecord(value.madeFrom)
          ? cut(value.madeFrom[piece], 40)
          : '';
        return mark ? [[piece, mark]] : [];
      }),
    ),
    title: cut(value.title, postLimits.postTitle),
    titles: lines(value.titles, postLimits.titles, postLimits.postTitle),
    caption: cut(value.caption, postLimits.caption),
    tags: lines(value.tags, postLimits.tags, postLimits.tag),
    script: cut(value.script, postLimits.script),
    slides: items(
      value.slides,
      postLimits.slides,
      (item, slideId): PostSlide => ({
        id: slideId,
        heading: cut(item.heading, postLimits.heading),
        text: cut(item.text, postLimits.slideText),
      }),
    ),
    checklist: items(
      value.checklist,
      postLimits.checklist,
      (item, itemId): CheckItem => ({
        id: itemId,
        text: cut(item.text, postLimits.checkText),
        done: item.done === true,
      }),
    ),
    posted:
      posted && isDay(posted.day)
        ? { day: posted.day, url: readLink(posted.url) }
        : null,
    checkNumbers: lines(value.checkNumbers, 10, 40),
  };
};

/**
 * One for each platform, in the same order, also where nothing was written yet.
 * Two devices that both start a text then change the same version, field by
 * field, and don't each bring a whole new one.
 */
const allVersions = (versions: PostVersion[]): PostVersion[] =>
  platforms.map(
    (platform) =>
      versions.find(({ id }) => id === platform) ?? newPostVersion(platform),
  );

export const parsePublishContent = (value: unknown): PublishContent => {
  const content = isRecord(value) ? value : {};
  return {
    title: cut(content.title, postLimits.title),
    language: oneOf(languages, content.language) ?? 'English',
    transcript: cut(content.transcript, postLimits.transcript),
    versions: allVersions(
      (Array.isArray(content.versions) ? content.versions : []).flatMap(
        (item) => parsePostVersion(item) ?? [],
      ),
    ),
  };
};

const time = (value: unknown): string =>
  typeof value === 'string' && Number.isFinite(Date.parse(value))
    ? value
    : new Date().toISOString();

/** Null when it belongs to nothing: neither a script nor a transcript. */
export const parsePublishSet = (value: unknown): PublishSet | null => {
  if (!isRecord(value)) return null;
  const content = parsePublishContent(value);
  const scriptId = cut(value.scriptId, 80) || null;
  const id = cut(value.id, 80);
  if (!id || (scriptId === null) !== (content.transcript.trim() !== '')) {
    return null;
  }
  return {
    ...content,
    id,
    scriptId,
    revision: Number.isInteger(value.revision) ? (value.revision as number) : 1,
    createdAt: time(value.createdAt),
    updatedAt: time(value.updatedAt),
  };
};

export const publishContentOf = ({
  title,
  language,
  transcript,
  versions,
}: PublishContent): PublishContent => ({
  title,
  language,
  transcript,
  versions: allVersions(versions),
});

/** The name of its place, for changes that aren't saved yet. */
export const sourceKey = ({ kind, id }: PostSource): string =>
  `${kind === 'script' ? 'script' : 'set'}:${id}`;
export const readSourceKey = (key: string): PostSource => {
  const [kind, ...id] = key.split(':');
  return {
    kind: kind === 'script' ? 'script' : 'transcript',
    id: id.join(':'),
  };
};

// --- What it is written from ----------------------------------------------------

/** The words of a script, one scene a paragraph. */
export const wordsOf = ({ scenes }: Pick<ScriptContent, 'scenes'>): string =>
  scenes
    .map(({ spoken, onScreen }) => spoken.trim() || onScreen.trim())
    .filter(Boolean)
    .join('\n\n')
    .slice(0, postLimits.transcript);

/** Short, and different for different words. Only to notice a change. */
export const markOf = (words: string): string => {
  let first = 0xdeadbeef;
  let second = 0x41c6ce57;
  for (const letter of words.normalize('NFC').replace(/\s+/g, ' ').trim()) {
    const code = letter.codePointAt(0) ?? 0;
    first = Math.imul(first ^ code, 2654435761);
    second = Math.imul(second ^ code, 1597334677);
  }
  return `${(first >>> 0).toString(36)}${(second >>> 0).toString(36)}`;
};

// --- Writing and changing -------------------------------------------------------

export const newPostVersion = (platform: Platform): PostVersion => ({
  id: platform,
  madeFrom: {},
  title: '',
  titles: [],
  caption: '',
  tags: [],
  script: '',
  slides: [],
  checklist: checklists[platform].map((item) => ({ ...item, done: false })),
  posted: null,
  checkNumbers: [],
});

export const versionOf = (
  { versions }: Pick<PublishContent, 'versions'>,
  platform: Platform,
): PostVersion | undefined => versions.find(({ id }) => id === platform);

/** Changes one platform's version. */
export const changeVersion = (
  content: PublishContent,
  platform: Platform,
  change: (version: PostVersion) => PostVersion,
): PublishContent => ({
  ...content,
  versions: allVersions(content.versions).map((version) =>
    version.id === platform ? change(version) : version,
  ),
});

/** Whether anything was written, so new text would replace something. */
export const hasText = (version: PostVersion | undefined): boolean =>
  version !== undefined &&
  Boolean(
    version.title ||
    version.caption ||
    version.tags.length ||
    version.script ||
    version.slides.length,
  );

export const hasPiece = (version: PostVersion, piece: PostPiece): boolean =>
  piece === 'titles'
    ? Boolean(version.title || version.titles.length)
    : piece === 'caption'
      ? Boolean(version.caption || version.tags.length)
      : piece === 'script'
        ? Boolean(version.script)
        : version.slides.length > 0;

/** "#Jaipur trip" as "Jaipurtrip": a tag ends at the first space. */
export const cleanTag = (value: string): string =>
  value.replace(notInTag, '').slice(0, postLimits.tag);

/** "#Jaipur #Bus trip" is three tags, but "Bus trip" on its own is one. */
export const readTags = (values: string[]): string[] => [
  ...new Set(
    values
      .flatMap((value) =>
        value.lastIndexOf('#') > 0 ? value.split(/[\s#]+/) : [value],
      )
      .map(cleanTag)
      .filter(Boolean),
  ),
];

/** What someone typed as an address; null when it can't be one. */
export const toLink = (value: string): string | null => {
  const text = value.trim();
  if (!text) return '';
  const link = readLink(
    /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`,
  );
  return link && new URL(link).hostname.includes('.') ? link : null;
};

/** The pieces the AI wrote before the words were changed. */
export const outdatedPieces = (
  version: PostVersion,
  words: string,
): PostPiece[] =>
  postPieces.filter((piece) => {
    const mark = version.madeFrom[piece];
    return mark && mark !== markOf(words) && hasPiece(version, piece);
  });

/** The creator says that these still fit the words as they are now. */
export const keepPieces = (
  version: PostVersion,
  pieces: PostPiece[],
  words: string,
): PostVersion => ({
  ...version,
  madeFrom: {
    ...version.madeFrom,
    ...Object.fromEntries(pieces.map((piece) => [piece, markOf(words)])),
  },
});

const textOf = (
  version: Pick<PostVersion, 'title' | 'titles' | 'caption' | 'script'> & {
    slides: PostDraft['slides'];
  },
  piece?: PostPiece,
): string =>
  [
    ...(!piece || piece === 'titles' ? [version.title, ...version.titles] : []),
    ...(!piece || piece === 'caption' ? [version.caption] : []),
    ...(!piece || piece === 'script' ? [version.script] : []),
    ...(!piece || piece === 'slides'
      ? version.slides.flatMap(({ heading, text }) => [heading, text])
      : []),
  ].join('\n');

/** Figures still in a piece that the creator never gave. */
export const openPostNumbers = (
  version: PostVersion,
  piece?: PostPiece,
): string[] =>
  version.checkNumbers.filter((number) =>
    hasNumber(textOf(version, piece), number),
  );

/** What a whole reply brings for each piece. An empty one isn't offered. */
export const piecesOf = (
  post: PostDraft,
): Array<{ piece: PostPiece; draft: PieceDraft }> => {
  const { titles, caption, tags, script, slides, check_numbers = [] } = post;
  const drafts: Record<PostPiece, PieceDraft> = {
    titles: { titles },
    caption: { caption, tags },
    script: { script },
    slides: { slides },
  };
  return postPieces
    .filter((piece) => piece !== 'slides' || slides.length > 0)
    .map((piece) => {
      const text = textOf({ ...post, title: '' }, piece);
      const numbers = check_numbers.filter((number) => hasNumber(text, number));
      return {
        piece,
        draft: {
          ...drafts[piece],
          ...(numbers.length > 0 ? { check_numbers: numbers } : {}),
        },
      };
    });
};

/** A piece of text that waits for the creator to say yes. */
export interface WaitingDraft {
  id: string;
  /** What it belongs to; see sourceKey. */
  source: string;
  platform: Platform;
  piece: PostPiece;
  /** A mark of the words it was written from. */
  madeFrom: string;
  draft: PieceDraft;
}

/** Puts new text in place of the old. The other pieces stay as they are. */
export const placeDraft = (
  version: PostVersion,
  { id, piece, madeFrom, draft }: WaitingDraft,
): PostVersion => {
  const { titles, caption, tags, script, slides } = draft;
  const next: PostVersion = {
    ...version,
    madeFrom: { ...version.madeFrom, [piece]: madeFrom },
    ...(titles ? { title: titles[0] ?? '', titles: titles.slice(1) } : {}),
    ...(caption === undefined ? {} : { caption, tags: tags ?? [] }),
    ...(script === undefined ? {} : { script }),
    // The same ids each time, so placing it in two tabs gives one set.
    ...(slides
      ? {
          slides: slides.map((slide, index) => ({
            id: `${id}-${index}`,
            ...slide,
          })),
        }
      : {}),
  };
  const numbers = [...version.checkNumbers, ...(draft.check_numbers ?? [])];
  return {
    ...next,
    checkNumbers: openPostNumbers({
      ...next,
      checkNumbers: [...new Set(numbers)],
    }).slice(0, 10),
  };
};

/** Takes one piece back to what it was. */
export const restorePiece = (
  version: PostVersion,
  before: PostVersion,
  piece: PostPiece,
): PostVersion => {
  const { title, titles, caption, tags, script, slides } = before;
  const fields: Record<PostPiece, Partial<PostVersion>> = {
    titles: { title, titles },
    caption: { caption, tags },
    script: { script },
    slides: { slides },
  };
  const madeFrom = { ...version.madeFrom };
  delete madeFrom[piece];
  const mark = before.madeFrom[piece];
  return {
    ...version,
    ...fields[piece],
    madeFrom: mark ? { ...madeFrom, [piece]: mark } : madeFrom,
    checkNumbers: [
      ...new Set([...version.checkNumbers, ...before.checkNumbers]),
    ].slice(0, 10),
  };
};

// --- A short version as a script of its own ---------------------------------------

/**
 * The short script of one platform as a script to write and film. The same text
 * always gets the same clientId, so asking twice opens the first one.
 */
export const scriptFromPost = (
  source: PostSource,
  { title, language }: Pick<PublishContent, 'title' | 'language'>,
  version: PostVersion,
  from?: Pick<Script, 'brief' | 'projectId'>,
): NewScript => {
  const parts = version.script
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter(Boolean);
  // One long paragraph is still one scene for each thought.
  const spoken = parts.length > 1 ? parts : version.script.trim().split('\n');
  const room = scriptLimits.scenes;
  const lines = [
    ...spoken.slice(0, room - 1),
    ...(spoken.length >= room ? [spoken.slice(room - 1).join(' ')] : []),
  ];
  const seconds = estimateSpeakSeconds(version.script);
  const numbers = openPostNumbers(version, 'script');
  return {
    clientId: `short-${markOf(`${sourceKey(source)} ${version.id} ${version.script}`)}`,
    projectId: from?.projectId ?? null,
    title: (version.title || title || 'Short version').slice(
      0,
      scriptLimits.title,
    ),
    platform: version.id,
    language,
    seconds:
      scriptLengths.find((length) => length >= seconds * 0.9) ??
      scriptLengths[scriptLengths.length - 1],
    status: 'draft',
    brief: {
      ...(from?.brief ?? parseBrief(null)),
      idea: (version.title || title || lines[0]).slice(0, scriptLimits.idea),
      hook: '',
    },
    scenes: lines.map((line, index) =>
      markNumbers(
        newScene(
          index === 0
            ? 'opening'
            : index === lines.length - 1
              ? 'payoff'
              : 'body',
          { spoken: line.trim().slice(0, scriptLimits.spoken) },
        ),
        numbers,
      ),
    ),
  };
};

// --- A pasted transcript ------------------------------------------------------------

const clock = String.raw`(?:\d{1,2}:)?\d{1,2}:\d{2}(?:[.,]\d{1,3})?`;
const timing = new RegExp(
  `^(?:${clock}\\s*-->\\s*${clock}.*|[[(]?${clock}[\\])]?)$`,
);
const spokenTime = new RegExp(`^[[(]?${clock}[\\])]?\\s+(?=\\S)`);

/**
 * Subtitles and copied transcripts come with a time on every line. Those would
 * end up in the texts, and count as figures the creator gave.
 */
export const cleanTranscript = (value: string): string => {
  const rows = value
    .replace(/\r/g, '')
    .replace(/^\uFEFF/, '')
    .split('\n');
  const isTiming = (row: string | undefined): boolean =>
    row !== undefined && timing.test(row.trim());
  if (rows.filter((row) => isTiming(row) || spokenTime.test(row)).length < 2) {
    return value.trim();
  }
  return rows
    .filter(
      (row, index) =>
        !isTiming(row) &&
        !/^WEBVTT\b/.test(row) &&
        // The number above a subtitle's time.
        !(/^\d+\s*$/.test(row) && isTiming(rows[index + 1])),
    )
    .map((row) => row.replace(spokenTime, '').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
};

// --- Taking it away ---------------------------------------------------------------

/** The caption as it is pasted into the app: text, then the hashtags. */
export const captionToPaste = ({
  caption,
  tags,
}: Pick<PostVersion, 'caption' | 'tags'>): string =>
  [caption.trim(), tags.map((tag) => `#${tag}`).join(' ')]
    .filter(Boolean)
    .join('\n\n');

export const slidesToPaste = (slides: PostSlide[]): string =>
  slides
    .map(({ heading, text }, index) =>
      [`${index + 1}. ${heading}`.trim(), text].filter(Boolean).join('\n'),
    )
    .join('\n\n');

/** One piece as it is copied. */
export const pieceText = (version: PostVersion, piece: PostPiece): string =>
  piece === 'titles'
    ? version.title
    : piece === 'caption'
      ? captionToPaste(version)
      : piece === 'script'
        ? version.script
        : slidesToPaste(version.slides);

const encoder = new TextEncoder();
/** Letters as people count them, or bytes where the platform counts those. */
export const lengthFor = (
  platform: Platform,
  what: 'title' | 'caption',
  text: string,
): { length: number; max: number; inBytes: boolean } | null => {
  const rule = platformRules[platform][what];
  if (!rule) return null;
  return {
    length: rule.inBytes ? encoder.encode(text).length : text.length,
    max: rule.max,
    inBytes: rule.inBytes === true,
  };
};

export const postsToMarkdown = (
  name: string,
  versions: PostVersion[],
): string =>
  [
    `# ${name || 'Post texts'}`,
    ...versions.map((version) =>
      [
        `## ${version.id}`,
        version.posted
          ? `Posted on ${version.posted.day}${version.posted.url ? `: ${version.posted.url}` : ''}`
          : '',
        version.title ? `### Title\n\n${version.title}` : '',
        version.titles.length > 0
          ? `### Other titles\n\n${version.titles.map((title) => `- ${title}`).join('\n')}`
          : '',
        captionToPaste(version)
          ? `### Caption\n\n${captionToPaste(version)}`
          : '',
        version.script ? `### Short script\n\n${version.script}` : '',
        version.slides.length > 0
          ? `### Carousel\n\n${slidesToPaste(version.slides)}`
          : '',
        version.checklist.length > 0
          ? `### Before posting\n\n${version.checklist
              .map(({ text, done }) => `- [${done ? 'x' : ' '}] ${text}`)
              .join('\n')}`
          : '',
      ]
        .filter(Boolean)
        .join('\n\n'),
    ),
  ].join('\n\n') + '\n';
