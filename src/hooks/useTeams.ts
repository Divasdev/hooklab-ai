import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useContext } from 'react';

import { can, type TeamAction } from '../config/teamPermissions';
import { cloudKeys } from '../lib/queryClient';
import { addCreator, removeCreator } from '../services/profileService';
import {
  copyProject,
  createTeam,
  deleteTeam,
  listInvitations,
  listPeople,
  listTeams,
  removeMember,
  renameTeam,
  revokeInvitation,
  setRole,
  transferTeam,
} from '../services/teamService';
import type { Team, TeamPerson, TeamRole } from '../types/teams';
import {
  teamCreatorStore,
  useAccountId,
  useTeamId,
  useWorkspaceId,
} from './useAccountData';

/** Opens a team's workspace, or one's own with null. */
export type OpenWorkspace = (team: string | null, to?: string) => void;
export const WorkspaceContext = createContext<OpenWorkspace>(() => undefined);
export const useOpenWorkspace = (): OpenWorkspace =>
  useContext(WorkspaceContext);

/** The teams this account is in, with its role in each. */
export const useTeams = () => {
  const userId = useAccountId();
  const teamId = useTeamId();
  return useQuery({
    queryKey: cloudKeys.teams(userId),
    queryFn: listTeams,
    enabled: Boolean(userId),
    // Someone can be removed, or get another role, while they are working.
    refetchInterval: teamId ? 60_000 : false,
  });
};

/** The open team, or null in one's own workspace. */
export const useTeam = (): Team | null => {
  const teamId = useTeamId();
  const { data } = useTeams();
  return (teamId && data?.find(({ id }) => id === teamId)) || null;
};

/**
 * What the open workspace allows, from config/teamPermissions. In one's own
 * workspace everything about one's own work is allowed.
 */
export const useCan = (): ((action: TeamAction) => boolean) => {
  const teamId = useTeamId();
  const team = useTeam();
  return (action) => !teamId || can(team?.role, action);
};

export const usePeople = () => {
  const workspace = useWorkspaceId();
  const teamId = useTeamId();
  return useQuery({
    queryKey: cloudKeys.people(workspace),
    queryFn: () => listPeople(teamId ?? ''),
    enabled: Boolean(workspace && teamId),
  });
};

/** Turns an id into a name: "You", someone in the team, or someone who left. */
export const useNames = (): ((id: string | null) => string) => {
  const userId = useAccountId();
  const { data } = usePeople();
  return (id) => {
    if (id && id === userId) return 'You';
    const person = data?.find((one) => one.id === id);
    return person
      ? nameOf(person)
      : data
        ? 'Someone who left'
        : 'Someone in the team';
  };
};

export const nameOf = (person: Pick<TeamPerson, 'name' | 'email'>): string =>
  person.name || person.email || 'No name yet';

export const useInvitations = (enabled: boolean) => {
  const workspace = useWorkspaceId();
  const teamId = useTeamId();
  return useQuery({
    queryKey: cloudKeys.invitations(workspace),
    queryFn: () => listInvitations(teamId ?? ''),
    enabled: Boolean(enabled && workspace && teamId),
  });
};

export const useCreateTeam = () => {
  const userId = useAccountId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => createTeam(name),
    // The new team has to be in the list before its workspace opens.
    onSuccess: () =>
      client.refetchQueries({ queryKey: cloudKeys.teams(userId) }),
  });
};

/** Everything that changes the open team or who is in it. */
export const useTeamActions = () => {
  const userId = useAccountId();
  const workspace = useWorkspaceId();
  const teamId = useTeamId() ?? '';
  const client = useQueryClient();
  const open = useOpenWorkspace();
  /** Back to one's own work first: the team's pages may not ask for it again. */
  const goHome = async (): Promise<void> => {
    open(null, '/team');
    client.removeQueries({ queryKey: ['account', workspace] });
    await client.invalidateQueries({ queryKey: cloudKeys.teams(userId) });
  };
  // Also after a refusal: the screen was out of date then.
  const onSettled = (): void => {
    for (const queryKey of [
      cloudKeys.teams(userId),
      cloudKeys.people(workspace),
      cloudKeys.invitations(workspace),
      ['account', workspace, 'links'],
      ['account', workspace, 'activity'],
    ]) {
      void client.invalidateQueries({ queryKey });
    }
  };
  return {
    rename: useMutation({
      mutationFn: (name: string) => renameTeam(teamId, name),
      onSettled,
    }),
    setRole: useMutation({
      mutationFn: ({ member, role }: { member: string; role: TeamRole }) =>
        setRole(teamId, member, role),
      onSettled,
    }),
    removePerson: useMutation({
      mutationFn: (member: string) => removeMember(teamId, member),
      onSettled,
    }),
    revokeInvitation: useMutation({
      mutationFn: (id: string) => revokeInvitation(id),
      onSettled,
    }),
    transfer: useMutation({
      mutationFn: (newOwner: string) => transferTeam(teamId, newOwner),
      onSettled,
    }),
    leave: useMutation({
      mutationFn: () => removeMember(teamId, userId),
      onSuccess: goHome,
    }),
    remove: useMutation({
      mutationFn: () => deleteTeam(teamId),
      onSuccess: goHome,
    }),
  };
};

export const useCreatorActions = () => {
  const workspace = useWorkspaceId();
  const teamId = useTeamId() ?? '';
  const client = useQueryClient();
  const refresh = () =>
    client.refetchQueries({ queryKey: cloudKeys.creators(workspace) });
  return {
    add: useMutation({
      mutationFn: (name: string) => addCreator(teamId, name),
      onSuccess: async ({ id }) => {
        await refresh();
        teamCreatorStore.set(id);
      },
    }),
    remove: useMutation({
      mutationFn: (id: string) => removeCreator(id),
      onSuccess: async () => {
        teamCreatorStore.set('');
        await refresh();
      },
    }),
  };
};

/** Copies or moves a project between one's own workspace and a team. */
export const useCopyProject = () => {
  const userId = useAccountId();
  const workspace = useWorkspaceId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({
      projectId,
      target,
      move,
    }: {
      projectId: string;
      target: string | null;
      move: boolean;
    }) => copyProject(projectId, target, move),
    // Hooks, scripts and planned days went along, on both sides.
    onSuccess: async (_, { target, move }) => {
      const there = target ? `${userId}/${target}` : userId;
      await Promise.all(
        (move ? [there, workspace] : [there]).map((owner) =>
          client.invalidateQueries({ queryKey: ['account', owner] }),
        ),
      );
    },
  });
};
