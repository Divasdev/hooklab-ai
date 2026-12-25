import type { Json, Row } from '../types/database';
import type { VoiceProfile } from '../types/creator';
import type { VoiceCopy } from '../utils/voiceSync';
import { voiceStore } from '../utils/workspace';
import { askCloud } from './cloud';

/**
 * The copy of My Voice in an account. It holds what HookLab learned and nothing
 * it was learned from; the database refuses any other field.
 */

const toCopy = (row: Row<'voice_profiles'>): VoiceCopy | null => {
  const voice = voiceStore.parse(row.voice);
  return voice
    ? { voice, revision: row.revision, agreedAt: row.agreed_at }
    : null;
};

/** Named one by one, so nothing else can ever come along. */
const toColumn = (voice: VoiceProfile): Json => ({
  summary: voice.summary,
  traits: voice.traits,
  avoid: voice.avoid,
  phrases: voice.phrases,
  sample: voice.sample,
});

export const loadVoiceCopy = async (
  userId: string,
): Promise<VoiceCopy | null> => {
  const { data } = await askCloud((cloud) =>
    cloud.from('voice_profiles').select('*').eq('user_id', userId),
  );
  return data[0] ? toCopy(data[0]) : null;
};

/** The first copy, when the creator says yes. Another device may have been first. */
export const startVoiceCopy = async (
  userId: string,
  voice: VoiceProfile,
): Promise<VoiceCopy | null> => {
  await askCloud((cloud) =>
    cloud
      .from('voice_profiles')
      .upsert([{ voice: toColumn(voice) }], {
        onConflict: 'user_id',
        ignoreDuplicates: true,
      })
      .select('user_id'),
  );
  return loadVoiceCopy(userId);
};

/**
 * Replaces the copy that was there at that revision. Otherwise nothing is changed
 * and the copy that is there now comes back, or null when it was switched off.
 */
export const saveVoiceCopy = async (
  userId: string,
  revision: number,
  voice: VoiceProfile,
): Promise<VoiceCopy | null> => {
  const { data } = await askCloud((cloud) =>
    cloud
      .from('voice_profiles')
      .update({ voice: toColumn(voice) })
      .eq('user_id', userId)
      .eq('revision', revision)
      .select('*'),
  );
  return data[0] ? toCopy(data[0]) : loadVoiceCopy(userId);
};

export const removeVoiceCopy = async (userId: string): Promise<void> => {
  await askCloud((cloud) =>
    cloud.from('voice_profiles').delete().eq('user_id', userId),
  );
};
