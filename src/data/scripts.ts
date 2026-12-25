import type {
  SceneEdit,
  ScenePart,
  ScriptStatus,
  VersionReason,
} from '../types/scripts';
import type { Purpose } from '../types/studio';

export const scriptStatusLabels: Record<ScriptStatus, string> = {
  draft: 'Draft',
  approved: 'Ready to film',
};

/** What each part of a video has to do, shown where its text is empty. */
export const partHints: Record<ScenePart, string> = {
  opening: 'The first thing you say',
  body: 'One step, moment or point',
  payoff: 'What the opening promised',
  cta: 'What you ask viewers to do',
};

export const goalLabels: Record<Purpose, string> = {
  reach: 'Reach new viewers',
  trust: 'Build trust',
  connect: 'Show who I am',
  convert: 'Bring work or sales',
};

export const sceneEditLabels: Record<Exclude<SceneEdit, 'custom'>, string> = {
  shorten: 'Shorten',
  clarify: 'Clarify',
  conversational: 'Make conversational',
};

/** Why a version was kept, said from the creator's side. */
export const versionLabels: Record<VersionReason, string> = {
  manual: 'Kept by you',
  ai_script: 'Before the whole script was rewritten',
  ai_scene: 'Before a scene was rewritten',
  hook: 'Before the opening line was replaced',
  restore: 'Before going back to an older version',
  conflict: 'The other copy, from two edits at once',
};
