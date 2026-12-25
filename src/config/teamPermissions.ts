import { teamRoles, type TeamRole } from '../types/teams.js';

/**
 * Who may do what in a team: the one place the screens ask. The database has the
 * final word (supabase/migrations/20261228090000_teams.sql); scripts/teams.test.mjs
 * tries every action below as every role and fails when the two disagree.
 *
 * Each action names the lowest role that may do it.
 */
export const teamActions = {
  'work.read': {
    minimum: 'viewer',
    label: 'See projects, scripts, the plan, comments and activity',
  },
  'comment.write': { minimum: 'viewer', label: 'Comment' },
  // Whoever can read a text can copy it, so a rule against it would only pretend.
  'project.copyOut': {
    minimum: 'viewer',
    label: 'Copy a project to their own workspace',
  },
  'work.write': {
    minimum: 'editor',
    label: 'Write hooks and scripts, plan and film',
  },
  'project.copyIn': {
    minimum: 'editor',
    label: 'Bring in a project of their own',
  },
  'assignment.write': {
    minimum: 'editor',
    label: 'Assign work and tick it off',
  },
  'comment.resolve': { minimum: 'editor', label: 'Settle comments' },
  'comment.reply': { minimum: 'editor', label: 'Answer a client' },
  'review.ask': { minimum: 'editor', label: 'Ask for a review' },
  'review.decide': {
    minimum: 'admin',
    label: 'Approve a script or ask for changes',
  },
  'project.remove': {
    minimum: 'admin',
    label: 'Delete a project or move it out of the team',
  },
  'comment.removeAny': {
    minimum: 'admin',
    label: 'Delete comments of others',
  },
  'deal.write': {
    minimum: 'editor',
    label: 'Work on brand deals and media kits',
  },
  'deal.money': {
    minimum: 'admin',
    label: 'See and note fees and payments of brand deals',
  },
  'deal.remove': { minimum: 'admin', label: 'Delete a brand deal' },
  'link.manage': { minimum: 'admin', label: 'Share with a client by link' },
  'profile.manage': { minimum: 'admin', label: 'Change creator profiles' },
  'team.rename': { minimum: 'admin', label: 'Rename the team' },
  'member.manage': {
    minimum: 'admin',
    label: 'Invite, change and remove editors and viewers',
  },
  'admin.manage': {
    minimum: 'owner',
    label: 'Invite, change and remove admins',
  },
  'team.transfer': { minimum: 'owner', label: 'Hand the team to someone else' },
  'team.delete': { minimum: 'owner', label: 'Delete the team' },
} as const satisfies Record<string, { minimum: TeamRole; label: string }>;

export type TeamAction = keyof typeof teamActions;

const rank = (role: TeamRole): number => teamRoles.indexOf(role);

export const can = (
  role: TeamRole | null | undefined,
  action: TeamAction,
): boolean =>
  Boolean(role) && rank(role as TeamRole) >= rank(teamActions[action].minimum);

/** People and roles below one's own; nobody manages an equal or the owner. */
export const canManage = (mine: TeamRole, theirs: TeamRole): boolean =>
  can(mine, theirs === 'admin' ? 'admin.manage' : 'member.manage') &&
  rank(theirs) < rank(mine);
