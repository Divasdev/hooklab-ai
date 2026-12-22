import { creatorTypes } from './creator.js';

/** Why a creator marked a hook as bad; the only free signal on hook quality. */
export const badHookReasons = [
  'off_topic',
  'made_up',
  'sounds_ai',
  'language',
] as const;
export type BadHookReason = (typeof badHookReasons)[number];

/**
 * Everything the app counts. Names and details come from this list only, so a
 * script, a hook or a question can never end up in the statistics.
 */
export const appEvents = {
  setup_done: creatorTypes,
  ideas_made: [],
  hooks_made: [],
  hook_copied: [],
  hook_posted: [],
  hook_bad: badHookReasons,
  ask_answered: [],
  plan_made: [],
  voice_made: [],
  app_error: [],
} as const satisfies Record<string, readonly string[]>;

export type AppEvent = keyof typeof appEvents;

/** Reaching one of these means the app was useful, not only opened. */
export const valueEvents: readonly AppEvent[] = ['hook_copied', 'hook_posted'];
