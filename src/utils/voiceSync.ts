import type { VoiceProfile } from '../types/creator';
import { createLocalStore } from './localStore';
import { voiceStore } from './workspace';

/**
 * My Voice in the account: only what HookLab learned, and only while the creator
 * wants it there. Having a copy in the account is the permission.
 */
export interface VoiceCopy {
  voice: VoiceProfile;
  revision: number;
  agreedAt: string;
}

/** The copy this browser last had in common with the account. */
export interface VoiceMark {
  revision: number;
  voice: VoiceProfile;
}

export const voiceMarkStore = createLocalStore(
  'hooklab_voice_synced',
  (value): VoiceMark | null => {
    if (typeof value !== 'object' || value === null) return null;
    const { revision, voice } = value as Record<string, unknown>;
    const parsed = voiceStore.parse(voice);
    return parsed && typeof revision === 'number' && revision > 0
      ? { revision, voice: parsed }
      : null;
  },
);

/** Parsed first, because the database gives the fields back in another order. */
export const sameVoice = (
  a: VoiceProfile | null,
  b: VoiceProfile | null,
): boolean =>
  JSON.stringify(voiceStore.parse(a)) === JSON.stringify(voiceStore.parse(b));

export type VoiceStep =
  /** Not kept in the account. */
  | 'off'
  /** Switched off on another device: this browser keeps its own. */
  | 'forget'
  | 'same'
  /** The account has a newer one, or this browser has none. */
  | 'take'
  /** A new one was learned here. */
  | 'push'
  /** Both changed, or they never had anything in common. The creator decides. */
  | 'ask';

export const nextVoiceStep = (
  local: VoiceProfile | null,
  copy: VoiceCopy | null,
  mark: VoiceMark | null,
): VoiceStep => {
  if (!copy) return mark ? 'forget' : 'off';
  if (!local) return 'take';
  if (sameVoice(local, copy.voice)) return 'same';
  if (!mark) return 'ask';
  if (sameVoice(local, mark.voice)) return 'take';
  return copy.revision === mark.revision ? 'push' : 'ask';
};
