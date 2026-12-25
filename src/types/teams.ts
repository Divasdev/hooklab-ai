import type { Scene } from './scripts.js';

/** From the fewest rights to the most. Each role can do what the ones before can. */
export const teamRoles = ['viewer', 'editor', 'admin', 'owner'] as const;
export type TeamRole = (typeof teamRoles)[number];
/** Ownership is handed over, never given out with an invitation. */
export const invitedRoles = ['viewer', 'editor', 'admin'] as const;
export type InvitedRole = (typeof invitedRoles)[number];

export interface Team {
  id: string;
  name: string;
  /** What the signed-in person is in it. */
  role: TeamRole;
}

export interface TeamPerson {
  id: string;
  name: string;
  role: TeamRole;
  /** Only told to admins, and to everyone about themselves. */
  email: string | null;
  joinedAt: string;
}

export interface Invitation {
  id: string;
  email: string;
  role: InvitedRole;
  expiresAt: string;
  createdAt: string;
}
/** "off": this site can't send mail. The link can be copied in every case. */
export type MailOutcome = 'sent' | 'off' | 'failed' | 'gone' | 'too_many';

export interface InvitationPreview {
  team: string;
  role: InvitedRole;
  inviter: string;
  /** "r…@example.com", enough to pick the right account. */
  email: string;
  expiresAt: string;
}
export type InvitationProblem =
  'unknown' | 'used' | 'revoked' | 'expired' | 'other_address' | 'full';

/** What a comment, an approval or a client link is about. */
export type WorkTarget =
  | { projectId: string; scriptId?: never }
  | { scriptId: string; projectId?: never };

export interface Assignment {
  id: string;
  projectId: string;
  title: string;
  assigneeId: string | null;
  /** "2026-12-31", or null when there is no hurry. */
  dueDay: string | null;
  doneAt: string | null;
  createdAt: string;
}
export type AssignmentFields = Pick<
  Assignment,
  'title' | 'assigneeId' | 'dueDay'
>;

export interface TeamComment {
  id: string;
  projectId: string | null;
  scriptId: string | null;
  sceneId: string | null;
  body: string;
  /** Null for a client, and for someone whose account is gone. */
  authorId: string | null;
  guestName: string | null;
  /** Set when the client on this link sees it too. */
  linkId: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

/** The words of a script, as they were when someone judged them. */
export interface ReviewedText {
  title: string;
  scenes: Array<
    Pick<Scene, 'id' | 'part' | 'spoken' | 'onScreen' | 'visual' | 'hold'>
  >;
}

export const reviewDecisions = ['approved', 'changes'] as const;
export type ReviewDecision = (typeof reviewDecisions)[number];

export interface Review {
  id: string;
  scriptId: string;
  status: 'waiting' | ReviewDecision;
  textHash: string;
  text: ReviewedText;
  note: string;
  askedBy: string | null;
  askedNote: string;
  decidedBy: string | null;
  guestName: string | null;
  decidedAt: string | null;
  createdAt: string;
}

export interface ReviewLink {
  id: string;
  projectId: string | null;
  scriptId: string | null;
  clientName: string;
  canComment: boolean;
  canApprove: boolean;
  createdBy: string | null;
  expiresAt: string;
  revokedAt: string | null;
  lastOpenedAt: string | null;
}
export interface ReviewLinkFields {
  clientName: string;
  days: number;
  canComment: boolean;
  canApprove: boolean;
}

/** What a client sees behind a link. Nothing else leaves the team. */
export interface ClientReview {
  client: string;
  team: string;
  expiresAt: string;
  canComment: boolean;
  canApprove: boolean;
  project: { title: string; platform: string; hook: string | null } | null;
  scripts: Array<
    ReviewedText & {
      id: string;
      platform: string;
      language: string;
      seconds: number;
      textHash: string;
      decision: {
        status: ReviewDecision;
        name: string;
        note: string;
        at: string;
        /** False once the text changed after it. */
        isCurrent: boolean;
      } | null;
    }
  >;
  comments: Array<{
    id: string;
    scriptId: string | null;
    sceneId: string | null;
    body: string;
    /** Null when the team answered. */
    name: string | null;
    at: string;
  }>;
}

export const activityKinds = [
  'project_added',
  'project_status',
  'project_removed',
  'script_added',
  'script_edited',
  'assigned',
  'assignment_done',
  'commented',
  'review_asked',
  'approved',
  'changes_asked',
  'link_made',
  'link_ended',
  'member_joined',
  'member_left',
  'member_removed',
  'role_changed',
  'owner_changed',
] as const;
export type ActivityKind = (typeof activityKinds)[number];

export interface Activity {
  id: string;
  kind: ActivityKind;
  projectId: string | null;
  scriptId: string | null;
  actorId: string | null;
  /** Names as they were then: a title, a role, a person's id, a client. */
  details: Record<string, string>;
  createdAt: string;
}

export const teamLimits = {
  name: 60,
  email: 254,
  assignment: 200,
  comment: 2000,
  note: 1000,
  clientName: 60,
  /** Creator profiles in one team. */
  profiles: 30,
} as const;

/** How many days a client link can work. The database allows 1 to 90. */
export const linkDays = [7, 14, 30, 90] as const;
