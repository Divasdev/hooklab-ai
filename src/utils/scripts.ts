import {
  languages,
  platforms,
  tones,
  type HookLanguage,
  type Platform,
  type ScriptOutline,
} from '../types/hooks';
import { contentTypes, type Project } from '../types/projects';
import {
  sceneParts,
  scriptLengths,
  scriptLimits,
  scriptStatuses,
  versionReasons,
  type NewScript,
  type Scene,
  type SceneDraft,
  type ScenePart,
  type Script,
  type ScriptBrief,
  type ScriptContent,
  type ScriptVersion,
} from '../types/scripts';
import { purposes } from '../types/studio';
import { createId } from './localStore';
import { estimateSpeakSeconds } from './speakTime';

// --- Reading what was stored --------------------------------------------------

type Fields = Record<string, unknown>;

export const isRecord = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const cut = (value: unknown, max: number): string =>
  typeof value === 'string' ? value.slice(0, max) : '';
const oneOf = <T>(allowed: readonly T[], value: unknown): T | undefined =>
  allowed.find((item) => item === value);

export const parseScene = (value: unknown): Scene | null => {
  if (!isRecord(value)) return null;
  const hold = Number(value.hold);
  const fillIn = cut(value.fillIn, 200);
  const numbers = Array.isArray(value.checkNumbers)
    ? value.checkNumbers
        .filter((item): item is string => typeof item === 'string')
        .slice(0, 5)
    : [];
  return {
    id: cut(value.id, 80) || createId(),
    part: oneOf(sceneParts, value.part) ?? 'body',
    spoken: cut(value.spoken, scriptLimits.spoken),
    onScreen: cut(value.onScreen, scriptLimits.onScreen),
    visual: cut(value.visual, scriptLimits.visual),
    hold: Number.isFinite(hold)
      ? Math.min(scriptLimits.hold, Math.max(0, hold))
      : 0,
    ...(fillIn ? { fillIn } : {}),
    ...(numbers.length > 0 ? { checkNumbers: numbers } : {}),
  };
};

export const parseBrief = (value: unknown): ScriptBrief => {
  const record = isRecord(value) ? value : {};
  const keptHook = cut(record.keptHook, scriptLimits.hook);
  return {
    idea: cut(record.idea, scriptLimits.idea),
    facts: cut(record.facts, scriptLimits.facts),
    hook: cut(record.hook, scriptLimits.hook),
    tone: oneOf(tones, record.tone) ?? 'Punchy',
    format: oneOf(contentTypes, record.format) ?? 'talking_head',
    audience: cut(record.audience, scriptLimits.audience),
    goal: oneOf(purposes, record.goal) ?? 'reach',
    cta: cut(record.cta, scriptLimits.cta),
    ...(keptHook ? { keptHook } : {}),
  };
};

/** Two scenes with one id would edit each other, so ids are made unique. */
const parseScenes = (value: unknown): Scene[] => {
  const seen = new Set<string>();
  return (Array.isArray(value) ? value : [])
    .flatMap((item) => parseScene(item) ?? [])
    .slice(0, scriptLimits.scenes)
    .map((scene) => {
      const id = seen.has(scene.id) ? createId() : scene.id;
      seen.add(id);
      return { ...scene, id };
    });
};

export const parseContent = (value: unknown): ScriptContent | null => {
  if (!isRecord(value)) return null;
  const platform = oneOf(platforms, value.platform);
  const language = oneOf(languages, value.language);
  if (!platform || !language) return null;
  return {
    // A name being retyped is empty for a moment; the script must survive that.
    title: cut(value.title, scriptLimits.title).trim() || 'Untitled script',
    platform,
    language,
    seconds: oneOf(scriptLengths, value.seconds) ?? 30,
    status: oneOf(scriptStatuses, value.status) ?? 'draft',
    brief: parseBrief(value.brief),
    scenes: parseScenes(value.scenes),
  };
};

const time = (value: unknown): string =>
  typeof value === 'string' && Number.isFinite(Date.parse(value))
    ? value
    : new Date().toISOString();

export const parseScript = (value: unknown): Script | null => {
  const content = parseContent(value);
  if (!content || !isRecord(value)) return null;
  const id = cut(value.id, 80);
  if (!id) return null;
  return {
    ...content,
    id,
    clientId: cut(value.clientId, 80) || id,
    projectId: cut(value.projectId, 80) || null,
    revision: Number.isInteger(value.revision) ? (value.revision as number) : 1,
    createdAt: time(value.createdAt),
    updatedAt: time(value.updatedAt),
  };
};

export const parseVersion = (value: unknown): ScriptVersion | null => {
  if (!isRecord(value)) return null;
  const content = parseContent(value.content);
  const reason = oneOf(versionReasons, value.reason);
  if (!content || !reason) return null;
  return {
    id: cut(value.id, 80) || createId(),
    reason,
    content,
    createdAt: time(value.createdAt),
  };
};

export const contentOf = ({
  title,
  platform,
  language,
  seconds,
  status,
  brief,
  scenes,
}: ScriptContent): ScriptContent => ({
  title,
  platform,
  language,
  seconds,
  status,
  brief,
  scenes,
});

/** Compared as parsed: the database returns the same fields in another order. */
export const sameContent = (a: ScriptContent, b: ScriptContent): boolean =>
  JSON.stringify(parseContent(a)) === JSON.stringify(parseContent(b));

// --- Timing ---------------------------------------------------------------------

export const wordCount = (text: string): number =>
  text.trim().split(/\s+/).filter(Boolean).length;

const round = (seconds: number): number => Math.round(seconds * 10) / 10;

/** An estimate from the words at a normal speaking pace, plus silent seconds. */
export const sceneSeconds = ({
  spoken,
  hold,
}: Pick<Scene, 'spoken' | 'hold'>): number =>
  round(estimateSpeakSeconds(spoken) + hold);

export interface ScriptTiming {
  seconds: number;
  words: number;
  /** Seconds over the chosen length; below zero when there is room left. */
  difference: number;
  fit: 'short' | 'fits' | 'over';
}

export const scriptTiming = (scenes: Scene[], target: number): ScriptTiming => {
  const seconds = round(
    scenes.reduce((total, scene) => total + sceneSeconds(scene), 0),
  );
  const difference = round(seconds - target);
  // People don't speak to the second, so a tenth either way is on target.
  const slack = Math.max(2, target * 0.1);
  return {
    seconds,
    words: scenes.reduce((total, scene) => total + wordCount(scene.spoken), 0),
    difference,
    fit: difference > slack ? 'over' : difference < -slack ? 'short' : 'fits',
  };
};

// --- Changing scenes ------------------------------------------------------------

export const newScene = (
  part: ScenePart = 'body',
  fields: Partial<Omit<Scene, 'id' | 'part'>> = {},
): Scene => ({
  id: createId(),
  part,
  spoken: '',
  onScreen: '',
  visual: '',
  hold: 0,
  ...fields,
});

/** The scenes someone starts from when they write it themselves. */
export const blankScenes = (brief: Pick<ScriptBrief, 'hook' | 'cta'>) => [
  newScene('opening', { spoken: brief.hook }),
  newScene('body'),
  newScene('payoff'),
  ...(brief.cta ? [newScene('cta', { spoken: brief.cta })] : []),
];

export const sceneFromDraft = (draft: SceneDraft, id = createId()): Scene => ({
  id,
  part: draft.part,
  spoken: draft.spoken,
  onScreen: draft.on_screen_text,
  visual: draft.visual,
  hold: 0,
  ...(draft.fill_in ? { fillIn: draft.fill_in } : {}),
  ...(draft.check_numbers?.length ? { checkNumbers: draft.check_numbers } : {}),
});

export const moveScene = (scenes: Scene[], id: string, by: -1 | 1): Scene[] => {
  const from = scenes.findIndex((scene) => scene.id === id);
  const to = from + by;
  if (from < 0 || to < 0 || to >= scenes.length) return scenes;
  const next = [...scenes];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
};

export const insertAfter = (
  scenes: Scene[],
  id: string | null,
  scene: Scene,
): Scene[] => {
  const at = id ? scenes.findIndex((item) => item.id === id) + 1 : 0;
  return [...scenes.slice(0, at), scene, ...scenes.slice(at)];
};

/** The figures still in the text; one the creator removed needs no check. */
export const openNumbers = (
  scene: Pick<Scene, 'spoken' | 'onScreen' | 'checkNumbers'>,
): string[] => {
  const text = `${scene.spoken} ${scene.onScreen}`.normalize('NFC');
  return (scene.checkNumbers ?? []).filter((number) =>
    text.includes(number.normalize('NFC')),
  );
};

/** What the creator still has to add: a blank is shown until it is filled. */
export const openFillIn = (
  scene: Pick<Scene, 'spoken' | 'onScreen' | 'fillIn'>,
): string | null =>
  /_{2,}/.test(`${scene.spoken} ${scene.onScreen}`)
    ? scene.fillIn || 'A real detail only you know.'
    : null;

export const countOpen = (scenes: Scene[]): number =>
  scenes.filter((scene) => openFillIn(scene) || openNumbers(scene).length > 0)
    .length;

/**
 * Puts another hook at the start. Only the old hook's own words are replaced:
 * whatever the creator added after it, or wrote instead of it, stays.
 */
export const replaceHook = <T extends Pick<ScriptContent, 'brief' | 'scenes'>>(
  script: T,
  hook: string,
): T => {
  const { hook: old } = script.brief;
  const [first, ...rest] = script.scenes;
  const opening = first ?? newScene('opening');
  const spoken =
    old && opening.spoken.startsWith(old)
      ? `${hook}${opening.spoken.slice(old.length)}`
      : opening.spoken.trim()
        ? `${hook}\n${opening.spoken}`
        : hook;
  const brief = { ...script.brief, hook };
  delete brief.keptHook;
  return { ...script, brief, scenes: [{ ...opening, spoken }, ...rest] };
};

// --- Starting a script ----------------------------------------------------------

/** What another page knows about the script it asks for. */
export interface ScriptSeed {
  idea?: string;
  facts?: string;
  hook?: string;
  title?: string;
  platform?: Platform;
  language?: HookLanguage;
  cta?: string;
  goal?: ScriptBrief['goal'];
  tone?: ScriptBrief['tone'];
  format?: ScriptBrief['format'];
  project?: { id: string; title: string };
  /** The planned video it is for, which then points at the script. */
  entryId?: string;
  /** What only the creator can add, and figures nobody has confirmed. */
  fillIn?: string;
  checkNumbers?: string[];
  /** An outline already made: each beat becomes a scene to fill in. */
  scenes?: Array<Partial<Omit<Scene, 'id'>>>;
}

export type OpenScript = (seed: ScriptSeed) => void;

/** A script for a project's video, opening with its final hook. */
export const scriptFromProject = (
  project: Pick<
    Project,
    'id' | 'title' | 'originalIdea' | 'platform' | 'contentType'
  >,
  hook = '',
): ScriptSeed => ({
  title: project.title,
  idea: project.originalIdea.trim() || project.title,
  hook,
  platform: project.platform,
  format: project.contentType,
  project: { id: project.id, title: project.title },
});

/** The words stay the creator's: a beat only says what its scene has to do. */
export const seedFromOutline = (
  { hook_recap: hook, beats, cta_suggestion: cta }: ScriptOutline,
  idea: string,
): Pick<ScriptSeed, 'idea' | 'hook' | 'cta' | 'scenes'> => ({
  idea: [
    idea.trim(),
    'Outline:',
    ...beats.map(({ label, description }) => `- ${label}: ${description}`),
  ]
    .filter(Boolean)
    .join('\n'),
  hook,
  cta: cta.length <= scriptLimits.cta ? cta : '',
  scenes: [
    { part: 'opening', spoken: hook },
    ...beats.map(({ description }, index): Partial<Omit<Scene, 'id'>> => ({
      part: index === beats.length - 1 ? 'payoff' : 'body',
      visual: description.slice(0, scriptLimits.visual),
    })),
    { part: 'cta', spoken: cta.slice(0, scriptLimits.spoken) },
  ],
});

/** Figures from an idea that nobody has confirmed stay marked in the script. */
export const markNumbers = (scene: Scene, numbers: string[]): Scene => {
  const open = openNumbers({ ...scene, checkNumbers: numbers });
  const all = [...new Set([...(scene.checkNumbers ?? []), ...open])];
  return all.length > 0 ? { ...scene, checkNumbers: all.slice(0, 5) } : scene;
};

export const titleForScript = (brief: ScriptBrief): string => {
  const [line = ''] = (brief.idea.trim() || brief.hook.trim()).split('\n');
  return line.length <= 80
    ? line || 'Untitled script'
    : `${line.slice(0, 79)}…`;
};

export const toNewScript = (
  content: Omit<ScriptContent, 'status'>,
  clientId: string,
  projectId: string | null,
): NewScript => ({ ...content, status: 'draft', clientId, projectId });

// --- Taking it elsewhere ----------------------------------------------------------

export const partLabels: Record<ScenePart, string> = {
  opening: 'Opening',
  body: 'Body',
  payoff: 'Payoff',
  cta: 'Call to action',
};

export const spokenText = (scenes: Scene[]): string =>
  scenes
    .map(({ spoken }) => spoken.trim())
    .filter(Boolean)
    .join('\n\n');

const summary = (script: ScriptContent): string => {
  const { seconds, words } = scriptTiming(script.scenes, script.seconds);
  return `${script.platform} · ${script.language} · about ${seconds} s of ${script.seconds} s · ${words} words`;
};

// A creator's own * or # must not turn into formatting.
const escapeMarkdown = (text: string): string =>
  text.replace(/([\\`*_[\]<>#|])/g, '\\$1');

export const toMarkdown = (script: ScriptContent): string => {
  const line = (label: string, text: string): string[] =>
    text.trim() ? [`**${label}:** ${escapeMarkdown(text.trim())}`, ''] : [];
  return [
    `# ${escapeMarkdown(script.title)}`,
    '',
    summary(script),
    '',
    ...script.scenes.flatMap((scene, index) => [
      `## ${index + 1}. ${partLabels[scene.part]} (about ${sceneSeconds(scene)} s)`,
      '',
      ...(scene.spoken.trim()
        ? [
            ...escapeMarkdown(scene.spoken.trim())
              .split('\n')
              .map((text) => `> ${text}`.trimEnd()),
            '',
          ]
        : []),
      ...line('On screen', scene.onScreen),
      ...line('Shot', scene.visual),
      ...line('Still to add', openFillIn(scene) ?? ''),
      ...line('Check', openNumbers(scene).join(', ')),
    ]),
  ]
    .join('\n')
    .trimEnd()
    .concat('\n');
};

export const toPlainText = (script: ScriptContent): string =>
  [
    script.title,
    summary(script),
    '',
    ...script.scenes.flatMap((scene, index) => {
      const fillIn = openFillIn(scene);
      const numbers = openNumbers(scene);
      return [
        `${index + 1}. ${partLabels[scene.part].toUpperCase()} (about ${sceneSeconds(scene)} s)`,
        ...(scene.spoken.trim() ? [scene.spoken.trim()] : []),
        ...(scene.onScreen.trim()
          ? [`On screen: ${scene.onScreen.trim()}`]
          : []),
        ...(scene.visual.trim() ? [`Shot: ${scene.visual.trim()}`] : []),
        ...(fillIn ? [`Still to add: ${fillIn}`] : []),
        ...(numbers.length > 0 ? [`Check: ${numbers.join(', ')}`] : []),
        '',
      ];
    }),
  ]
    .join('\n')
    .trimEnd()
    .concat('\n');

/** A file name from the title, in any script, without what systems refuse. */
export const fileNameFor = (title: string, ending: string): string =>
  `${
    title
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'script'
  }.${ending}`;
