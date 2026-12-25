import type { Json, Row } from '../types/database';
import {
  activityKinds,
  invitedRoles,
  reviewDecisions,
  type Activity,
  type Assignment,
  type AssignmentFields,
  type Invitation,
  type InvitationPreview,
  type InvitationProblem,
  type InvitedRole,
  type Review,
  type ReviewDecision,
  type ReviewedText,
  type ReviewLink,
  type ReviewLinkFields,
  type Team,
  type TeamComment,
  type TeamPerson,
  type TeamRole,
  type WorkTarget,
} from '../types/teams';
import { askCloud, CloudError } from './cloud';

/**
 * Teams, the people in them and what they do together. The database checks every
 * right again; config/teamPermissions.ts only decides what the screens offer.
 */

const oneOf = <T extends string>(
  allowed: readonly T[],
  value: string,
  otherwise: T,
): T => allowed.find((item) => item === value) ?? otherwise;

/** Answers of our own database functions: their shape is set in the migration. */
const shaped = <T>(value: Json): T => value as unknown as T;

// --- Teams and people ---------------------------------------------------------------

export const listTeams = async (): Promise<Team[]> => {
  const { data } = await askCloud((cloud) => cloud.rpc('list_teams'));
  return shaped<Team[]>(data);
};

export const createTeam = async (name: string): Promise<string> => {
  const { data } = await askCloud((cloud) =>
    cloud.rpc('create_team', { team_name: name }),
  );
  return data;
};

export const renameTeam = async (team: string, name: string): Promise<void> => {
  await askCloud((cloud) =>
    cloud.from('teams').update({ name }).eq('id', team).select('id').single(),
  );
};

export const deleteTeam = async (team: string): Promise<void> => {
  await askCloud((cloud) =>
    cloud.from('teams').delete().eq('id', team).select('id').single(),
  );
};

export const listPeople = async (team: string): Promise<TeamPerson[]> => {
  const { data } = await askCloud((cloud) =>
    cloud.rpc('team_people', { team }),
  );
  return shaped<TeamPerson[]>(data);
};

export const setRole = async (
  team: string,
  member: string,
  role: TeamRole,
): Promise<void> => {
  await askCloud((cloud) =>
    cloud.rpc('set_member_role', { team, member, new_role: role }),
  );
};

/** Also how someone leaves: with their own id. */
export const removeMember = async (
  team: string,
  member: string,
): Promise<void> => {
  await askCloud((cloud) => cloud.rpc('remove_member', { team, member }));
};

export const transferTeam = async (
  team: string,
  newOwner: string,
): Promise<void> => {
  await askCloud((cloud) =>
    cloud.rpc('transfer_team', { team, new_owner: newOwner }),
  );
};

// --- Invitations ----------------------------------------------------------------------

export const listInvitations = async (team: string): Promise<Invitation[]> => {
  const { data } = await askCloud((cloud) =>
    cloud
      .from('team_invitations')
      .select('id, email, role, expires_at, created_at')
      .eq('team_id', team)
      .is('accepted_at', null)
      .is('revoked_at', null)
      .order('created_at', { ascending: false }),
  );
  return data.map((row) => ({
    id: row.id,
    email: row.email,
    role: oneOf(invitedRoles, row.role, 'viewer'),
    expiresAt: row.expires_at,
    createdAt: row.created_at,
  }));
};

export type InviteAnswer =
  | { status: 'invited'; id: string; token: string; expiresAt: string }
  | { status: 'bad_address' | 'member' | 'too_many' };

/** The token is in this answer and nowhere else; the database keeps a hash. */
export const invite = async (
  team: string,
  address: string,
  role: InvitedRole,
): Promise<InviteAnswer> => {
  const { data } = await askCloud((cloud) =>
    cloud.rpc('invite_member', { team, address, new_role: role }),
  );
  return shaped<InviteAnswer>(data);
};

export const revokeInvitation = async (invitation: string): Promise<void> => {
  await askCloud((cloud) => cloud.rpc('revoke_invitation', { invitation }));
};

export const readInvitation = async (
  token: string,
): Promise<
  ({ status: 'open' } & InvitationPreview) | { status: InvitationProblem }
> => {
  const { data } = await askCloud((cloud) =>
    cloud.rpc('read_invitation', { token }),
  );
  return shaped(data);
};

export const acceptInvitation = async (
  token: string,
): Promise<
  { status: 'joined'; team: string } | { status: InvitationProblem }
> => {
  const { data } = await askCloud((cloud) =>
    cloud.rpc('accept_invitation', { token }),
  );
  return shaped(data);
};

// --- Moving work ------------------------------------------------------------------------

/** To a team, or to one's own work with null. Returns the id of the new one. */
export const copyProject = async (
  projectId: string,
  target: string | null,
  removeSource: boolean,
): Promise<string> => {
  const { data } = await askCloud((cloud) =>
    cloud.rpc('copy_project', {
      source_project: projectId,
      ...(target ? { target_team: target } : {}),
      remove_source: removeSource,
    }),
  );
  return data;
};

// --- Assignments ----------------------------------------------------------------------------

const toAssignment = (row: Row<'assignments'>): Assignment => ({
  id: row.id,
  projectId: row.project_id,
  title: row.title,
  assigneeId: row.assignee_id,
  dueDay: row.due_day,
  doneAt: row.done_at,
  createdAt: row.created_at,
});

/** Of one project, or everything still open in the team. */
export const listAssignments = async (
  team: string,
  projectId?: string,
): Promise<Assignment[]> => {
  const { data } = await askCloud((cloud) => {
    const all = cloud.from('assignments').select('*').eq('team_id', team);
    return (
      projectId ? all.eq('project_id', projectId) : all.is('done_at', null)
    )
      .order('due_day', { nullsFirst: false })
      .order('created_at');
  });
  return data.map(toAssignment);
};

export const addAssignment = async (
  team: string,
  projectId: string,
  fields: AssignmentFields,
): Promise<void> => {
  await askCloud((cloud) =>
    cloud
      .from('assignments')
      .insert({
        team_id: team,
        project_id: projectId,
        title: fields.title,
        assignee_id: fields.assigneeId,
        due_day: fields.dueDay,
      })
      .select('id')
      .single(),
  );
};

export const changeAssignment = async (
  id: string,
  change: Partial<AssignmentFields & Pick<Assignment, 'doneAt'>>,
): Promise<void> => {
  await askCloud((cloud) =>
    cloud
      .from('assignments')
      .update({
        title: change.title,
        assignee_id: change.assigneeId,
        due_day: change.dueDay,
        done_at: change.doneAt,
      })
      .eq('id', id)
      .select('id')
      .single(),
  );
};

export const removeAssignment = async (id: string): Promise<void> => {
  await askCloud((cloud) =>
    cloud.from('assignments').delete().eq('id', id).select('id').single(),
  );
};

// --- Comments ---------------------------------------------------------------------------------

const toComment = (row: Row<'comments'>): TeamComment => ({
  id: row.id,
  projectId: row.project_id,
  scriptId: row.script_id,
  sceneId: row.scene_id,
  body: row.body,
  authorId: row.author_id,
  guestName: row.guest_name,
  linkId: row.link_id,
  resolvedAt: row.resolved_at,
  createdAt: row.created_at,
});

export const listComments = async (
  target: WorkTarget,
): Promise<TeamComment[]> => {
  const { data } = await askCloud((cloud) => {
    const all = cloud.from('comments').select('*');
    return (
      target.scriptId
        ? all.eq('script_id', target.scriptId)
        : all.eq('project_id', target.projectId ?? '')
    )
      .order('created_at')
      .order('id');
  });
  return data.map(toComment);
};

export const addComment = async (
  team: string,
  target: WorkTarget,
  fields: { body: string; sceneId?: string | null; linkId?: string | null },
): Promise<void> => {
  await askCloud((cloud) =>
    cloud
      .from('comments')
      .insert({
        team_id: team,
        project_id: target.projectId ?? null,
        script_id: target.scriptId ?? null,
        scene_id: fields.sceneId ?? null,
        body: fields.body,
        link_id: fields.linkId ?? null,
      })
      .select('id')
      .single(),
  );
};

export const settleComment = async (
  id: string,
  settled: boolean,
): Promise<void> => {
  await askCloud((cloud) =>
    cloud
      .from('comments')
      .update({ resolved_at: settled ? new Date().toISOString() : null })
      .eq('id', id)
      .select('id')
      .single(),
  );
};

export const removeComment = async (id: string): Promise<void> => {
  await askCloud((cloud) =>
    cloud.from('comments').delete().eq('id', id).select('id').single(),
  );
};

// --- Reviews ------------------------------------------------------------------------------------

const toReview = (row: Row<'reviews'>): Review => ({
  id: row.id,
  scriptId: row.script_id,
  status: oneOf(
    ['waiting', ...reviewDecisions] as const,
    row.status,
    'waiting',
  ),
  textHash: row.text_hash,
  text: shaped<ReviewedText>(row.content),
  note: row.note,
  askedBy: row.asked_by,
  askedNote: row.asked_note,
  decidedBy: row.decided_by,
  guestName: row.guest_name,
  decidedAt: row.decided_at,
  createdAt: row.created_at,
});

/** Newest first. Each one belongs to the text it was about. */
export const listReviews = async (scriptId: string): Promise<Review[]> => {
  const { data } = await askCloud((cloud) =>
    cloud
      .from('reviews')
      .select('*')
      .eq('script_id', scriptId)
      .order('created_at', { ascending: false })
      .limit(20),
  );
  return data.map(toReview);
};

/** Everything in the team someone asked for and nobody decided, oldest first. */
export const listWaitingReviews = async (team: string): Promise<Review[]> => {
  const { data } = await askCloud((cloud) =>
    cloud
      .from('reviews')
      .select('*')
      .eq('team_id', team)
      .eq('status', 'waiting')
      .order('created_at')
      .limit(20),
  );
  return data.map(toReview);
};

export const askReview = async (
  scriptId: string,
  message: string,
): Promise<void> => {
  await askCloud((cloud) =>
    cloud.rpc('ask_review', { script: scriptId, message }),
  );
};

/** "changed" when someone edited the text meanwhile: nothing is decided then. */
export const decideReview = async (
  scriptId: string,
  decision: ReviewDecision,
  message: string,
  seenText: string,
): Promise<'saved' | 'changed'> => {
  const { data } = await askCloud((cloud) =>
    cloud.rpc('decide_review', {
      script: scriptId,
      decision,
      message,
      seen_text: seenText,
    }),
  );
  return shaped<{ status: 'saved' | 'changed' }>(data).status;
};

// --- Client links ---------------------------------------------------------------------------------

// The hash of the token can't be read, so the columns are named.
const linkColumns =
  'id, project_id, script_id, client_name, can_comment, can_approve, created_by, expires_at, revoked_at, last_opened_at, created_at';

/** Those that still work, of one project or script or of the whole team. */
export const listLinks = async (
  team: string,
  target?: WorkTarget,
): Promise<ReviewLink[]> => {
  const { data } = await askCloud((cloud) => {
    const all = cloud
      .from('review_links')
      .select(linkColumns)
      .eq('team_id', team)
      .is('revoked_at', null)
      .gt('expires_at', new Date().toISOString());
    return (
      target?.scriptId
        ? all.eq('script_id', target.scriptId)
        : target?.projectId
          ? all.eq('project_id', target.projectId)
          : all
    ).order('created_at', { ascending: false });
  });
  return data.map((row) => ({
    id: row.id,
    projectId: row.project_id,
    scriptId: row.script_id,
    clientName: row.client_name,
    canComment: row.can_comment,
    canApprove: row.can_approve,
    createdBy: row.created_by,
    expiresAt: row.expires_at,
    revokedAt: row.revoked_at,
    lastOpenedAt: row.last_opened_at,
  }));
};

/** The token is in this answer and nowhere else. */
export const createLink = async (
  team: string,
  target: WorkTarget,
  fields: ReviewLinkFields,
): Promise<{ id: string; token: string; expiresAt: string }> => {
  const { data } = await askCloud((cloud) =>
    cloud.rpc('create_review_link', {
      team,
      client: fields.clientName,
      days: fields.days,
      ...(target.scriptId
        ? { script: target.scriptId }
        : { project: target.projectId }),
      allow_comments: fields.canComment,
      allow_approval: fields.canApprove,
    }),
  );
  return shaped(data);
};

export const revokeLink = async (link: string): Promise<void> => {
  await askCloud((cloud) => cloud.rpc('revoke_review_link', { link }));
};

// --- Activity ----------------------------------------------------------------------------------------

/** Newest first, of one project or of the whole team. */
export const listActivity = async (
  team: string,
  projectId?: string,
): Promise<Activity[]> => {
  const { data } = await askCloud((cloud) => {
    const all = cloud.from('team_activity').select('*').eq('team_id', team);
    return (projectId ? all.eq('project_id', projectId) : all)
      .order('created_at', { ascending: false })
      .order('id')
      .limit(30);
  });
  return data.flatMap((row) => {
    const kind = activityKinds.find((known) => known === row.kind);
    return kind
      ? [
          {
            id: row.id,
            kind,
            projectId: row.project_id,
            scriptId: row.script_id,
            actorId: row.actor_id,
            details: shaped<Record<string, string>>(row.details),
            createdAt: row.created_at,
          },
        ]
      : [];
  });
};

/** Refusals of a role that changed meanwhile read better with a reason. */
export const teamProblem = (error: unknown): string =>
  error instanceof CloudError && error.problem === 'refused'
    ? "Your role in this team doesn't allow that. It may have changed just now."
    : error instanceof CloudError
      ? error.message
      : 'Something went wrong. Try again.';
