import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { cloudKeys } from '../lib/queryClient';
import {
  addAssignment,
  addComment,
  askReview,
  changeAssignment,
  createLink,
  decideReview,
  listActivity,
  listAssignments,
  listComments,
  listLinks,
  listReviews,
  listWaitingReviews,
  removeAssignment,
  removeComment,
  revokeLink,
  settleComment,
} from '../services/teamService';
import type {
  Assignment,
  AssignmentFields,
  ReviewDecision,
  ReviewLinkFields,
  WorkTarget,
} from '../types/teams';
import { useTeamId, useWorkspaceId } from './useAccountData';

/**
 * What a team does together on a project or a script. None of it exists in one's
 * own workspace, so these queries never run there.
 */

const idOf = (target: WorkTarget): string =>
  target.scriptId ?? target.projectId;

/** Others write too, so an open page looks again now and then. */
const shared = { staleTime: 5_000, refetchInterval: 45_000 } as const;

export const useAssignments = (projectId?: string) => {
  const workspace = useWorkspaceId();
  const teamId = useTeamId();
  return useQuery({
    queryKey: cloudKeys.assignments(workspace, projectId),
    queryFn: () => listAssignments(teamId ?? '', projectId),
    enabled: Boolean(workspace && teamId),
    ...shared,
  });
};

export const useComments = (target: WorkTarget) => {
  const workspace = useWorkspaceId();
  const teamId = useTeamId();
  return useQuery({
    queryKey: cloudKeys.comments(workspace, idOf(target)),
    queryFn: () => listComments(target),
    enabled: Boolean(workspace && teamId),
    ...shared,
  });
};

export const useReviews = (scriptId: string) => {
  const workspace = useWorkspaceId();
  const teamId = useTeamId();
  return useQuery({
    queryKey: cloudKeys.reviews(workspace, scriptId),
    queryFn: () => listReviews(scriptId),
    enabled: Boolean(workspace && teamId),
    ...shared,
  });
};

export const useWaitingReviews = () => {
  const workspace = useWorkspaceId();
  const teamId = useTeamId();
  return useQuery({
    queryKey: cloudKeys.reviews(workspace, 'waiting'),
    queryFn: () => listWaitingReviews(teamId ?? ''),
    enabled: Boolean(workspace && teamId),
    ...shared,
  });
};

export const useLinks = (enabled: boolean, target?: WorkTarget) => {
  const workspace = useWorkspaceId();
  const teamId = useTeamId();
  return useQuery({
    queryKey: cloudKeys.links(workspace, target && idOf(target)),
    queryFn: () => listLinks(teamId ?? '', target),
    enabled: Boolean(enabled && workspace && teamId),
    staleTime: 5_000,
  });
};

export const useActivity = (projectId?: string) => {
  const workspace = useWorkspaceId();
  const teamId = useTeamId();
  return useQuery({
    queryKey: cloudKeys.activity(workspace, projectId),
    queryFn: () => listActivity(teamId ?? '', projectId),
    enabled: Boolean(workspace && teamId),
    ...shared,
  });
};

/** Everything a member does here also shows up in the activity. */
export const useTeamWork = () => {
  const workspace = useWorkspaceId();
  const teamId = useTeamId() ?? '';
  const client = useQueryClient();
  const refresh = (...parts: string[]) =>
    // Awaited, so a form is only free again once its result is on screen.
    Promise.all(
      [...parts, 'activity'].map((part) =>
        client.invalidateQueries({ queryKey: ['account', workspace, part] }),
      ),
    );
  // Also after a refusal: what was on screen is out of date then.
  const assignments = { onSettled: () => refresh('assignments') };
  const comments = { onSettled: () => refresh('comments') };
  const reviews = { onSettled: () => refresh('reviews') };
  const links = { onSettled: () => refresh('links') };

  return {
    assign: useMutation({
      mutationFn: ({
        projectId,
        fields,
      }: {
        projectId: string;
        fields: AssignmentFields;
      }) => addAssignment(teamId, projectId, fields),
      ...assignments,
    }),
    changeAssignment: useMutation({
      mutationFn: ({
        id,
        change,
      }: {
        id: string;
        change: Partial<AssignmentFields & Pick<Assignment, 'doneAt'>>;
      }) => changeAssignment(id, change),
      ...assignments,
    }),
    removeAssignment: useMutation({
      mutationFn: (id: string) => removeAssignment(id),
      ...assignments,
    }),
    comment: useMutation({
      mutationFn: ({
        target,
        ...fields
      }: {
        target: WorkTarget;
        body: string;
        sceneId?: string | null;
        linkId?: string | null;
      }) => addComment(teamId, target, fields),
      ...comments,
    }),
    settle: useMutation({
      mutationFn: ({ id, settled }: { id: string; settled: boolean }) =>
        settleComment(id, settled),
      ...comments,
    }),
    removeComment: useMutation({
      mutationFn: (id: string) => removeComment(id),
      ...comments,
    }),
    askReview: useMutation({
      mutationFn: ({
        scriptId,
        message,
      }: {
        scriptId: string;
        message: string;
      }) => askReview(scriptId, message),
      ...reviews,
    }),
    decide: useMutation({
      mutationFn: ({
        scriptId,
        decision,
        message,
        seenText,
      }: {
        scriptId: string;
        decision: ReviewDecision;
        message: string;
        seenText: string;
      }) => decideReview(scriptId, decision, message, seenText),
      ...reviews,
    }),
    createLink: useMutation({
      mutationFn: ({
        target,
        fields,
      }: {
        target: WorkTarget;
        fields: ReviewLinkFields;
      }) => createLink(teamId, target, fields),
      ...links,
    }),
    revokeLink: useMutation({
      mutationFn: (id: string) => revokeLink(id),
      ...links,
    }),
  };
};
