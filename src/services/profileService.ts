import type { Row, Update } from '../types/database';
import {
  contentGoals,
  type AccountProfile,
  type CreatorDna,
  type Preferences,
} from '../types/account';
import {
  audienceLevels,
  creatorTypes,
  personalityTraits,
} from '../types/creator';
import { hookWindows, languages, platforms, tones } from '../types/hooks';
import { contentTypes } from '../types/projects';
import { askCloud, CloudError } from './cloud';

const oneOf = <T>(allowed: readonly T[], value: unknown): T | null =>
  allowed.find((item) => item === value) ?? null;
/** Keeps the stored order: the first platform is the one used by default. */
const only = <T extends string>(
  allowed: readonly T[],
  values: readonly string[],
): T[] => values.filter((value): value is T => allowed.includes(value as T));

// --- Account ------------------------------------------------------------------

const toProfile = (row: Row<'profiles'>): AccountProfile => ({
  name: row.full_name,
  avatarPath: row.avatar_path,
  onboardingCompleted: row.onboarding_completed,
  onboardingStep: row.onboarding_step,
});

export const loadProfile = async (userId: string): Promise<AccountProfile> => {
  const { data } = await askCloud((cloud) =>
    cloud.from('profiles').select('*').eq('id', userId).single(),
  );
  return toProfile(data);
};

export const saveProfile = async (
  userId: string,
  change: Partial<AccountProfile>,
): Promise<AccountProfile> => {
  const { data } = await askCloud((cloud) =>
    cloud
      .from('profiles')
      .update({
        full_name: change.name,
        avatar_path: change.avatarPath,
        onboarding_completed: change.onboardingCompleted,
        onboarding_step: change.onboardingStep,
      })
      .eq('id', userId)
      .select()
      .single(),
  );
  return toProfile(data);
};

// --- Creator DNA ----------------------------------------------------------------

const texts = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];

const toDna = (row: Row<'creator_profiles'>): CreatorDna => {
  const examples = (row.example_content ?? {}) as Record<string, unknown>;
  return {
    creator_name: row.creator_name,
    bio: row.bio,
    creator_type: oneOf(creatorTypes, row.creator_type),
    niche: row.niche,
    sub_niches: row.sub_niches,
    target_audience: row.target_audience,
    audience_level: oneOf(audienceLevels, row.audience_level),
    audience_interests: row.audience_interests,
    audience_problems: row.audience_problems,
    preferred_platforms: only(platforms, row.preferred_platforms),
    preferred_languages: only(languages, row.preferred_languages),
    preferred_hook_duration: oneOf(hookWindows, row.preferred_hook_duration),
    content_pillars: row.content_pillars,
    content_format: oneOf(contentTypes, row.content_format),
    preferred_tone: oneOf(tones, row.preferred_tone),
    personality: only(personalityTraits, row.personality),
    writing_style: row.writing_style,
    content_goals: only(contentGoals, row.content_goals),
    common_phrases: row.common_phrases,
    words_to_avoid: row.words_to_avoid,
    example_content: {
      hooks: texts(examples.hooks),
      scripts: texts(examples.scripts),
    },
  };
};

export const loadDna = async (userId: string): Promise<CreatorDna> => {
  const { data } = await askCloud((cloud) =>
    cloud
      .from('creator_profiles')
      .select('*')
      .eq('user_id', userId)
      .eq('is_primary', true)
      .single(),
  );
  return toDna(data);
};

export const saveDna = async (
  userId: string,
  change: Partial<CreatorDna>,
): Promise<CreatorDna> => {
  const { data } = await askCloud((cloud) =>
    cloud
      .from('creator_profiles')
      .update(change satisfies Update<'creator_profiles'>)
      .eq('user_id', userId)
      .eq('is_primary', true)
      .select()
      .single(),
  );
  return toDna(data);
};

// --- Preferences ------------------------------------------------------------------

const toPreferences = (row: Row<'user_preferences'>): Preferences => ({
  theme: row.theme === 'night' ? 'night' : 'default',
  platform: oneOf(platforms, row.default_platform),
  language: oneOf(languages, row.default_language),
  hookWindow: oneOf(hookWindows, row.default_hook_window),
  saveHistory: row.save_history,
  touched: row.updated_at !== row.created_at,
});

export const loadPreferences = async (userId: string): Promise<Preferences> => {
  const { data } = await askCloud((cloud) =>
    cloud.from('user_preferences').select('*').eq('user_id', userId).single(),
  );
  return toPreferences(data);
};

export const savePreferences = async (
  userId: string,
  change: Partial<Omit<Preferences, 'touched'>>,
): Promise<Preferences> => {
  const { data } = await askCloud((cloud) =>
    cloud
      .from('user_preferences')
      .update({
        theme: change.theme,
        default_platform: change.platform,
        default_language: change.language,
        default_hook_window: change.hookWindow,
        save_history: change.saveHistory,
      })
      .eq('user_id', userId)
      .select()
      .single(),
  );
  return toPreferences(data);
};

// --- Picture ------------------------------------------------------------------------

const bucket = 'avatars';
/** Links to private pictures stop working after an hour. */
export const avatarLinkSeconds = 60 * 60;

export const loadAvatarUrl = async (path: string): Promise<string> => {
  const { data } = await askCloud(async (cloud) => {
    const { data: link, error } = await cloud.storage
      .from(bucket)
      .createSignedUrl(path, avatarLinkSeconds);
    if (error) throw error;
    return { data: link.signedUrl, error: null, status: 200 };
  });
  return data;
};

/** Uploads first and removes the old file last, so a failure keeps the old one. */
export const replaceAvatar = async (
  userId: string,
  picture: Blob | null,
  oldPath: string | null,
): Promise<AccountProfile> => {
  let path: string | null = null;
  if (picture) {
    const extension = picture.type === 'image/webp' ? 'webp' : 'jpg';
    path = `${userId}/${crypto.randomUUID()}.${extension}`;
    const uploadPath = path;
    await askCloud(async (cloud) => {
      const { error } = await cloud.storage
        .from(bucket)
        .upload(uploadPath, picture, { contentType: picture.type });
      if (error) throw new CloudError('other', "That picture didn't upload.");
      return { data: true, error: null, status: 200 };
    });
  }
  const profile = await saveProfile(userId, { avatarPath: path });
  if (oldPath) {
    await askCloud(async (cloud) => {
      await cloud.storage.from(bucket).remove([oldPath]);
      return { data: true, error: null, status: 200 };
    }).catch(() => {
      console.warn('The old profile picture could not be removed.');
    });
  }
  return profile;
};
