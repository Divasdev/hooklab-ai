import { createHash } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

import type { MailOutcome } from '../types/teams.js';
import { isRecord } from './creatorContext.js';
import { sendJson } from './http.js';
import { getMailSender, invitationMail } from './mail.js';
import { getAccountService } from './session.js';

type Env = Record<string, string | undefined>;

type MailAnswer =
  | {
      status: 'send';
      email: string;
      role: string;
      expiresAt: string;
      team: string;
      inviter: string | null;
    }
  | { status: 'gone' | 'too_many' };

/**
 * Asks the database, as the person who is signed in, what may be mailed. It only
 * answers someone who manages the team, names the one address the invitation is
 * for, and counts. So nobody can send mail to an address of their choice here.
 * The database checks the session itself, so it isn't checked twice.
 */
const askDatabase = async (
  request: IncomingMessage,
  token: string,
  env: Env,
): Promise<MailAnswer | null> => {
  const service = getAccountService(env);
  const session = /^Bearer [\w.-]+$/.exec(request.headers.authorization ?? '');
  if (!service || !session) return null;
  try {
    const response = await fetch(`${service.url}/rest/v1/rpc/invitation_mail`, {
      method: 'POST',
      headers: {
        apikey: service.key,
        Authorization: session[0],
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ token }),
      signal: AbortSignal.timeout(8000),
    });
    return response.ok ? ((await response.json()) as MailAnswer) : null;
  } catch {
    return null;
  }
};

/**
 * GET says whether this site can send mail. POST `{ action: "invite", token }`
 * mails an invitation that was just made. The link can always be copied instead.
 */
export const handleTeamRequest = async (
  request: IncomingMessage,
  response: ServerResponse,
  body: unknown,
  env: Env = process.env,
): Promise<void> => {
  const sender = getMailSender(env);
  if (request.method === 'GET') {
    sendJson(response, 200, { canMail: sender !== null });
    return;
  }
  const token = isRecord(body) && body.action === 'invite' ? body.token : null;
  if (typeof token !== 'string' || !/^[0-9a-f]{64}$/.test(token)) {
    sendJson(response, 400, { error: 'That is not an invitation.' });
    return;
  }
  const say = (mail: MailOutcome): void => sendJson(response, 200, { mail });
  // Before asking: the database counts every mail it allows.
  if (!sender) return say('off');
  const answer = await askDatabase(request, token, env);
  if (!answer) return say('failed');
  if (answer.status !== 'send') return say(answer.status);
  const sent = await sender.send(
    invitationMail({
      to: answer.email,
      // Behind the "#", so it is never part of a request or a server's log.
      link: `${sender.siteUrl}/join#${token}`,
      key: createHash('sha256')
        .update(`${token}:${new Date().toISOString().slice(0, 16)}`)
        .digest('hex'),
      team: answer.team,
      inviter: answer.inviter ?? '',
      role: answer.role,
      expiresAt: answer.expiresAt,
    }),
  );
  say(sent ? 'sent' : 'failed');
};
