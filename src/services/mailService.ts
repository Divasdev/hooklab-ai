import { getSupabase } from '../lib/supabase';
import type { MailOutcome } from '../types/teams';

const outcomes: readonly MailOutcome[] = [
  'sent',
  'off',
  'failed',
  'gone',
  'too_many',
];

/** Whether this site has a mail service. False also when that isn't known. */
export const canSendMail = async (): Promise<boolean> => {
  try {
    const response = await fetch('/api/team');
    const answer = (await response.json()) as { canMail?: unknown };
    return response.ok && answer.canMail === true;
  } catch {
    return false;
  }
};

/**
 * Mails an invitation that was just made. The server only gets the link's own
 * secret and this person's session; the database says which address it is for.
 */
export const mailInvitation = async (token: string): Promise<MailOutcome> => {
  try {
    const { auth } = await getSupabase();
    const session = (await auth.getSession()).data.session;
    if (!session) return 'failed';
    const response = await fetch('/api/team', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ action: 'invite', token }),
    });
    const answer = (await response.json()) as { mail?: unknown };
    return outcomes.find((known) => known === answer.mail) ?? 'failed';
  } catch {
    return 'failed';
  }
};
