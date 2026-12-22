import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryKey,
} from '@tanstack/react-query';

import { cloudKeys } from '../lib/queryClient';
import {
  avatarLinkSeconds,
  loadAvatarUrl,
  loadDna,
  loadPreferences,
  loadProfile,
  replaceAvatar,
  saveDna,
  savePreferences,
  saveProfile,
} from '../services/profileService';
import type { AccountProfile, CreatorDna, Preferences } from '../types/account';
import { useAuth } from './useAuth';

/** The signed-in account's id. "" for guests, whose queries never run. */
export const useAccountId = (): string => useAuth().user?.id ?? '';

/** Rarely change, and every change made here updates them at once. */
const steady = { staleTime: 5 * 60_000 };

export const useProfile = () => {
  const userId = useAccountId();
  return useQuery({
    queryKey: cloudKeys.profile(userId),
    queryFn: () => loadProfile(userId),
    enabled: Boolean(userId),
    ...steady,
  });
};

export const useDna = () => {
  const userId = useAccountId();
  return useQuery({
    queryKey: cloudKeys.creator(userId),
    queryFn: () => loadDna(userId),
    enabled: Boolean(userId),
    ...steady,
  });
};

export const usePreferences = () => {
  const userId = useAccountId();
  return useQuery({
    queryKey: cloudKeys.preferences(userId),
    queryFn: () => loadPreferences(userId),
    enabled: Boolean(userId),
    ...steady,
  });
};

/** Saves a change and puts the saved row straight into the cache. */
const useSave = <Change, Saved>(
  keyFor: (userId: string) => QueryKey,
  save: (userId: string, change: Change) => Promise<Saved>,
) => {
  const userId = useAccountId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (change: Change) => save(userId, change),
    onSuccess: (saved) => client.setQueryData(keyFor(userId), saved),
  });
};

export const useSaveProfile = () =>
  useSave<Partial<AccountProfile>, AccountProfile>(
    cloudKeys.profile,
    saveProfile,
  );

export const useSaveDna = () =>
  useSave<Partial<CreatorDna>, CreatorDna>(cloudKeys.creator, saveDna);

type PreferencesChange = Partial<Omit<Preferences, 'touched'>>;

/** A switch moves the moment it is touched, and back if saving fails. */
export const useSavePreferences = () => {
  const userId = useAccountId();
  const client = useQueryClient();
  const key = cloudKeys.preferences(userId);
  return useMutation({
    mutationFn: (change: PreferencesChange) => savePreferences(userId, change),
    // One at a time, so an older reply can't undo a newer choice.
    scope: { id: `preferences-${userId}` },
    onMutate: (change) => {
      const before = client.getQueryData<Preferences>(key);
      if (before) client.setQueryData(key, { ...before, ...change });
      return before;
    },
    onSuccess: (saved) => {
      if (client.isMutating({ mutationKey: key }) <= 1) {
        client.setQueryData(key, saved);
      }
    },
    onError: (_error, _change, before) => {
      if (before) client.setQueryData(key, before);
    },
    mutationKey: key,
  });
};

export const useSaveAvatar = () => {
  const { data: profile } = useProfile();
  return useSave<Blob | null, AccountProfile>(
    cloudKeys.profile,
    (userId, picture) =>
      replaceAvatar(userId, picture, profile?.avatarPath ?? null),
  );
};

export const useAvatarUrl = (): string | undefined => {
  const userId = useAccountId();
  const path = useProfile().data?.avatarPath ?? '';
  return useQuery({
    queryKey: cloudKeys.avatar(userId, path),
    queryFn: () => loadAvatarUrl(path),
    enabled: Boolean(userId && path),
    // Renewed before the link stops working.
    staleTime: (avatarLinkSeconds - 600) * 1000,
    refetchInterval: (avatarLinkSeconds - 600) * 1000,
  }).data;
};
