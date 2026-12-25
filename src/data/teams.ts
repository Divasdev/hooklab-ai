import type {
  Activity,
  InvitationProblem,
  MailOutcome,
  TeamRole,
} from '../types/teams';
import { projectStatuses } from '../types/projects';
import { statusLabels } from './projects';

/** Wording for teams. Who may do what is in config/teamPermissions. */
export const roleLabels: Record<TeamRole, string> = {
  owner: 'Owner',
  admin: 'Admin',
  editor: 'Editor',
  viewer: 'Viewer',
};

export const roleHints: Record<TeamRole, string> = {
  owner: 'Everything, and the only one who can hand over or delete the team.',
  admin: 'Writes, approves, shares with clients and manages people.',
  editor: 'Writes hooks and scripts, plans, films and asks for reviews.',
  viewer: 'Reads and comments. Fees and payments stay with the admins.',
};

/** "an admin", "a viewer". */
export const aRole = (role: TeamRole): string =>
  role === 'admin' || role === 'editor'
    ? `an ${role}`
    : role === 'owner'
      ? 'the owner'
      : `a ${role}`;

export const mailTexts: Record<MailOutcome, string> = {
  sent: 'The email is on its way. You can also send the link yourself.',
  off: "This site can't send email yet, so send the link yourself.",
  failed: "The email didn't go out. Send the link yourself.",
  gone: 'This invitation no longer works. Make a new one.',
  too_many:
    'This invitation was already mailed three times. Send the link yourself.',
};

export const invitationProblems: Record<
  InvitationProblem,
  { title: string; text: string }
> = {
  unknown: {
    title: "This invitation link doesn't work",
    text: 'Part of it may be missing. Open the whole link again, or ask for a new one.',
  },
  used: {
    title: 'This invitation was already used',
    text: 'Each link works once. If it was you, the team is in your workspace menu. If not, ask for a new link.',
  },
  revoked: {
    title: 'This invitation was taken back',
    text: 'Someone in the team turned the link off or sent a newer one. Ask them for a new link.',
  },
  expired: {
    title: 'This invitation has run out',
    text: 'Links work for seven days. Ask for a new one.',
  },
  other_address: {
    title: 'This invitation is for another email address',
    text: 'Sign in with the address it was sent to, or ask for an invitation to this one.',
  },
  full: {
    title: 'This team is full',
    text: 'It already has 50 people. The owner has to make room first.',
  },
};

/**
 * One line about something that happened. "who" turns an id into a name; a
 * client has no account, so their name comes with the entry.
 */
export const describeActivity = (
  { kind, actorId, details }: Pick<Activity, 'kind' | 'actorId' | 'details'>,
  who: (id: string | null) => string,
): string => {
  const actor =
    details.client && !kind.startsWith('link_')
      ? `${details.client} (client)`
      : who(actorId);
  const title = `“${details.title ?? ''}”`;
  const name = who(details.person ?? null);
  const person = name === 'You' ? 'you' : name;
  const role = aRole(
    (details.role in roleLabels ? details.role : 'viewer') as TeamRole,
  );
  switch (kind) {
    case 'project_added':
      return `${actor} added ${title}`;
    case 'project_removed':
      return `${actor} took ${title} out of the team`;
    case 'project_status': {
      const status = projectStatuses.find((known) => known === details.status);
      return `${actor} set the status to ${status ? statusLabels[status].toLowerCase() : 'something new'}`;
    }
    case 'script_added':
      return `${actor} added the script ${title}`;
    case 'script_edited':
      return `${actor} changed the script ${title}`;
    case 'assigned':
      return details.person
        ? `${actor} gave ${title} to ${details.person === actorId ? (name === 'You' ? 'yourself' : 'themselves') : person}`
        : `${actor} added the task ${title}`;
    case 'assignment_done':
      return `${actor} finished ${title}`;
    case 'commented':
      return `${actor} commented`;
    case 'review_asked':
      return `${actor} asked for a review`;
    case 'approved':
      return `${actor} approved the script`;
    case 'changes_asked':
      return `${actor} asked for changes`;
    case 'link_made':
      return `${actor} made a client link for ${details.client || 'a client'}`;
    case 'link_ended':
      return `The client link for ${details.client || 'a client'} was turned off`;
    case 'member_joined':
      return `${name} joined as ${role}`;
    case 'member_left':
      return `${details.name || 'Someone'} left the team`;
    case 'member_removed':
      return `${actor} removed ${details.name || 'someone'}`;
    case 'role_changed':
      return `${actor} made ${person} ${role}`;
    case 'owner_changed':
      return `${actor} handed the team to ${person}`;
  }
};
