import type { ProjectRef } from '../types/projects';
import type { NewScript, Scene, ScriptContent } from '../types/scripts';
import { defaultsStore, dnaStore } from './creatorDna';
import { createId, createLocalStore } from './localStore';
import { findUnsupportedNumbers } from './numbers';
import {
  blankScenes,
  contentOf,
  isRecord,
  markNumbers,
  newScene,
  parseContent,
  titleForScript,
  type ScriptSeed,
} from './scripts';
import { profileStore } from './workspace';

/**
 * A script that is still being set up. It stays in this browser, so a refresh
 * keeps it, and its clientId makes two presses of a button one script.
 */
export interface ScriptSetup extends ScriptContent {
  clientId: string;
  project: ProjectRef | null;
  /** The planned video this script is for. */
  entryId: string | null;
  fillIn: string;
  /** Figures from an AI idea the creator hasn't confirmed. */
  checkNumbers: string[];
  /** Something was typed here, so replacing it needs a way back. */
  touched: boolean;
}

const parseSetup = (value: unknown): ScriptSetup | null => {
  const content = parseContent(value);
  if (!content || !isRecord(value) || typeof value.clientId !== 'string') {
    return null;
  }
  const { project } = value;
  return {
    ...content,
    title: typeof value.title === 'string' ? value.title.slice(0, 120) : '',
    clientId: value.clientId,
    project:
      isRecord(project) &&
      typeof project.id === 'string' &&
      typeof project.title === 'string'
        ? { id: project.id, title: project.title }
        : null,
    entryId:
      typeof value.entryId === 'string' ? value.entryId.slice(0, 80) : null,
    fillIn: typeof value.fillIn === 'string' ? value.fillIn.slice(0, 200) : '',
    checkNumbers: Array.isArray(value.checkNumbers)
      ? value.checkNumbers
          .filter((item): item is string => typeof item === 'string')
          .slice(0, 5)
      : [],
    touched: value.touched === true,
  };
};

export const setupStore = createLocalStore('hooklab_script_setup', parseSetup);

/**
 * What another page knows comes first, then Settings and Creator DNA (already
 * combined for the studio), then the short profile, then the app's own default.
 */
export const setupFromSeed = (seed: ScriptSeed = {}): ScriptSetup => {
  const defaults = defaultsStore.get();
  const profile = profileStore.get();
  return {
    title: seed.title ?? '',
    platform:
      seed.platform ??
      defaults?.platform ??
      profile?.platform ??
      'Instagram Reels',
    language:
      seed.language ?? defaults?.language ?? profile?.language ?? 'English',
    seconds: 30,
    status: 'draft',
    brief: {
      idea: (seed.idea ?? '').slice(0, 3000),
      facts: (seed.facts ?? '').slice(0, 2000),
      hook: (seed.hook ?? '').slice(0, 600),
      tone: seed.tone ?? defaults?.tone ?? 'Punchy',
      format: seed.format ?? 'talking_head',
      audience: (dnaStore.get()?.audience ?? '').slice(0, 200),
      goal: seed.goal ?? 'reach',
      cta: (seed.cta ?? '').slice(0, 200),
    },
    scenes: (seed.scenes ?? []).map(({ part, ...fields }) =>
      newScene(part, fields),
    ),
    clientId: createId(),
    project: seed.project ?? null,
    entryId: seed.entryId ?? null,
    fillIn: seed.fillIn ?? '',
    checkNumbers: seed.checkNumbers ?? [],
    touched: false,
  };
};

/** Starts a new setup and returns the unfinished one it replaced, if any. */
export const startSetup = (seed: ScriptSeed = {}): ScriptSetup | null => {
  const before = setupStore.get();
  setupStore.set(setupFromSeed(seed));
  return before?.touched ? before : null;
};

/** Forgets a setup once its script exists, unless another one was started. */
export const finishSetup = (clientId: string): void => {
  if (setupStore.get()?.clientId === clientId) setupStore.set(null);
};

/** Figures still in the text that the real details don't back up. */
export const unconfirmed = ({ brief, checkNumbers }: ScriptSetup): string[] =>
  checkNumbers.filter(
    (number) =>
      `${brief.idea} ${brief.hook}`.includes(number) &&
      findUnsupportedNumbers(brief.facts, number).length > 0,
  );

export const scriptFromSetup = (
  setup: ScriptSetup,
  written?: { title: string; scenes: Scene[] },
): NewScript => {
  const { brief } = setup;
  const own =
    setup.scenes.length > 0
      ? setup.scenes.map((scene, index) =>
          index === 0 && brief.hook ? { ...scene, spoken: brief.hook } : scene,
        )
      : blankScenes(brief);
  const numbers = unconfirmed(setup);
  return {
    ...contentOf(setup),
    title: setup.title.trim() || written?.title || titleForScript(brief),
    scenes: (written?.scenes ?? own).map((scene) =>
      markNumbers(scene, numbers),
    ),
    clientId: setup.clientId,
    projectId: setup.project?.id ?? null,
  };
};
