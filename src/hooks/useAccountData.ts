import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryKey,
} from '@tanstack/react-query';
import { useCallback, useSyncExternalStore } from 'react';

import { getTeamId, onScopeChange } from '../lib/accountScope';
import { cloudKeys } from '../lib/queryClient';
import { CloudError } from '../services/cloud';
import {
  avatarLinkSeconds,
  listCreators,
  loadAvatarUrl,
  loadDna,
  loadPreferences,
  loadProfile,
  replaceAvatar,
  saveCreator,
  saveDna,
  savePreferences,
  saveProfile,
  type TeamCreator,
} from '../services/profileService';
import type { AccountProfile, CreatorDna, Preferences } from '../types/account';
import { createLocalStore } from '../utils/localStore';
import { useAuth } from './useAuth';
import { useLocalStore } from './useLocalStore';

/** The signed-in account's id. "" for guests, whose queries never run. */
export const useAccountId = (): string => useAuth().user?.id ?? '';

/** The team whose workspace is open, or null. */
export const useTeamId = (): string | null =>
  useSyncExternalStore(onScopeChange, getTeamId, () => null);

/**
 * Whose work is on screen: the account, or the account in a team. Everything a
 * team can share is kept in memory under this. "" for guests.
 */
export const useWorkspaceId = (): string => {
  const userId = useAccountId();
  const teamId = useTeamId();
  return userId && teamId ? `${userId}/${teamId}` : userId;
};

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

/** Which of a team's creators is being worked for. "" is the first one. */
export const teamCreatorStore = createLocalStore(
  'hooklab_team_creator',
  (value) => (typeof value === 'string' ? value : ''),
);

const chosen = (creators: TeamCreator[], id: string): TeamCreator | undefined =>
  creators.find((creator) => creator.id === id) ?? creators[0];

export const useTeamCreators = () => {
  const workspace = useWorkspaceId();
  const teamId = useTeamId();
  return useQuery({
    queryKey: cloudKeys.creators(workspace),
    queryFn: () => listCreators(teamId ?? ''),
    enabled: Boolean(workspace && teamId),
    ...steady,
  });
};

/** The creator in use in a team, or undefined outside one. */
export const useTeamCreator = (): TeamCreator | undefined => {
  const id = useLocalStore(teamCreatorStore);
  const { data } = useTeamCreators();
  return data && chosen(data, id);
};

/** Creator DNA: the account's own, or of the creator in use in a team. */
export const useDna = () => {
  const userId = useAccountId();
  const workspace = useWorkspaceId();
  const teamId = useTeamId();
  const creatorId = useLocalStore(teamCreatorStore);
  const own = useQuery({
    queryKey: cloudKeys.creator(userId),
    queryFn: () => loadDna(userId),
    enabled: Boolean(userId && !teamId),
    ...steady,
  });
  const inTeam = useQuery({
    queryKey: cloudKeys.creators(workspace),
    queryFn: () => listCreators(teamId ?? ''),
    enabled: Boolean(userId && teamId),
    select: useCallback(
      (creators: TeamCreator[]) => chosen(creators, creatorId)?.dna,
      [creatorId],
    ),
    ...steady,
  });
  return teamId ? inTeam : own;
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

export const useSaveDna = () => {
  const userId = useAccountId();
  const workspace = useWorkspaceId();
  const teamId = useTeamId();
  const creator = useTeamCreator();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (change: Partial<CreatorDna>): Promise<void> => {
      if (!teamId) {
        const saved = await saveDna(userId, change);
        client.setQueryData(cloudKeys.creator(userId), saved);
        return;
      }
      if (!creator) throw new CloudError('missing');
      const saved = await saveCreator(creator.id, change);
      client.setQueryData<TeamCreator[]>(
        cloudKeys.creators(workspace),
        (creators) =>
          creators?.map((item) => (item.id === saved.id ? saved : item)),
      );
    },
  });
};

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
