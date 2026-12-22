import type { CreatorProfile } from '../types/creator';
import { defaultsStore } from './creatorDna';
import { readDraft, type Draft } from './draft';

/**
 * What the hook page opens with. Unfinished text keeps the settings it was
 * written with. With nothing unfinished, an account starts from its own
 * defaults, and a guest from the settings they used last.
 */
export const openingDraft = (
  hasAccount: boolean,
  profile: CreatorProfile | null,
): Draft => {
  if (!hasAccount) {
    return readDraft(
      profile ? { platform: profile.platform, language: profile.language } : {},
    );
  }
  const defaults = defaultsStore.get() ?? {};
  const draft = readDraft(defaults);
  return draft.script.trim() || draft.hookB.trim()
    ? draft
    : { ...draft, ...defaults, projectId: null };
};
