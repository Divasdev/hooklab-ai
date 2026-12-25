import type { PostgrestError } from '@supabase/supabase-js';

import { getTeamId } from '../lib/accountScope';
import { getSupabase, type Cloud } from '../lib/supabase';

export type CloudProblem =
  | 'offline'
  | 'session'
  | 'refused'
  | 'full'
  | 'duplicate'
  | 'missing'
  | 'setup'
  | 'other';

const messages: Record<CloudProblem, string> = {
  offline: "Couldn't reach your account. Check your connection and try again.",
  session: 'Your session ended. Sign in again to continue.',
  refused: "That isn't available to this account.",
  full: 'This list is full. Delete something you no longer need first.',
  duplicate: 'That is already saved.',
  missing: "That isn't there any more. It may have been deleted.",
  setup: "Accounts aren't ready here yet. The site's database isn't set up.",
  other: 'Something went wrong with your account. Try again.',
};

/** In a team the reason can also be one's role, which others can change. */
const teamMessages: Partial<Record<CloudProblem, string>> = {
  refused: "Your role in this team doesn't allow that.",
  missing:
    "That isn't there any more, or your role in this team doesn't allow it.",
};
const messageFor = (problem: CloudProblem): string =>
  (getTeamId() ? teamMessages[problem] : undefined) ?? messages[problem];

/** A failed read or write of account data, with a message for the creator. */
export class CloudError extends Error {
  constructor(
    readonly problem: CloudProblem,
    message: string = messageFor(problem),
  ) {
    super(message);
    this.name = 'CloudError';
  }
}

const problemOf = (
  { code, message }: Pick<PostgrestError, 'code' | 'message'>,
  status: number,
): CloudProblem => {
  if (status === 0 || status >= 500 || /fetch|network/i.test(message)) {
    return 'offline';
  }
  if (status === 401 || code === 'PGRST301' || code === 'PGRST303') {
    return 'session';
  }
  if (message.includes('row_limit')) return 'full';
  if (code === '23505') return 'duplicate';
  if (code === 'PGRST116' || code === '23503' || /not_found/.test(message)) {
    return 'missing';
  }
  // No such table or function: the migrations haven't run on this project.
  if (['PGRST202', 'PGRST205', '42P01', '42883'].includes(code)) return 'setup';
  return code === '42501' ? 'refused' : 'other';
};

interface Reply<T> {
  data: T;
  error: PostgrestError | null;
  status: number;
  count?: number | null;
}

/** Runs one request and turns every kind of failure into a CloudError. */
export const askCloud = async <T>(
  request: (cloud: Cloud) => PromiseLike<Reply<T>>,
): Promise<{ data: NonNullable<T>; count: number }> => {
  let reply: Reply<T>;
  try {
    reply = await request(await getSupabase());
  } catch {
    throw new CloudError('offline');
  }
  if (reply.error) {
    // Codes only: the message of a database error can quote what was typed.
    console.warn('Account request failed:', reply.status, reply.error.code);
    throw new CloudError(problemOf(reply.error, reply.status));
  }
  return { data: reply.data as NonNullable<T>, count: reply.count ?? 0 };
};

export const cloudMessage = (error: unknown): string =>
  error instanceof CloudError ? error.message : messages.other;

/** For pages behind a link, whose readers may have no account at all. */
export const linkMessage = (error: unknown): string =>
  error instanceof CloudError && error.problem === 'offline'
    ? "Couldn't reach HookLab. Check your connection and try again."
    : 'Something went wrong. Try again.';
