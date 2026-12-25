import { useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';

import { can, canManage } from '../../config/teamPermissions';
import { aRole, mailTexts, roleHints, roleLabels } from '../../data/teams';
import { useInvitations, useTeamActions } from '../../hooks/useTeams';
import { canSendMail, mailInvitation } from '../../services/mailService';
import { invite, teamProblem } from '../../services/teamService';
import {
  invitedRoles,
  teamLimits,
  type InvitedRole,
  type Team,
} from '../../types/teams';
import { describeDay, toDay } from '../../utils/dates';
import { joinLink } from '../../utils/secretLinks';
import { showToast } from '../../utils/toast';
import { field, primaryButton, quietButton } from '../styles';
import { Field } from '../ui/Field';
import { CopyLink } from './CopyLink';
import { LoadProblem } from './LoadProblem';

const refusals = {
  bad_address: 'Check the email address.',
  member: 'This person is in the team already.',
  too_many: 'A team can send 20 invitations a day. Try again tomorrow.',
} as const;

/** Inviting someone, and the invitations nobody has used yet. */
export function TeamInvitations({ team }: { team: Team }) {
  const invitations = useInvitations(true);
  const { revokeInvitation } = useTeamActions();
  const mail = useQuery({
    queryKey: ['can-send-mail'],
    queryFn: canSendMail,
    staleTime: Infinity,
  });
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<InvitedRole>('editor');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<{
    link: string;
    email: string;
    role: InvitedRole;
    expiresAt: string;
    said: string;
  } | null>(null);
  const roles = invitedRoles.filter(
    (name) => name !== 'admin' || can(team.role, 'admin.manage'),
  );

  const send = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    const address = email.trim();
    if (!address) return setProblem('Write the email address first.');
    setBusy(true);
    setProblem('');
    try {
      const answer = await invite(team.id, address, role);
      if (answer.status !== 'invited') {
        setProblem(refusals[answer.status]);
        return;
      }
      // The invitation stands either way; the mail is only one way to hand it on.
      const outcome = mail.data ? await mailInvitation(answer.token) : 'off';
      setMade({
        link: joinLink(answer.token),
        email: address,
        role,
        expiresAt: answer.expiresAt,
        said: mailTexts[outcome],
      });
      setEmail('');
    } catch (error) {
      setProblem(teamProblem(error));
    } finally {
      setBusy(false);
      void invitations.refetch();
    }
  };

  return (
    <div className="space-y-5">
      {made ? (
        <CopyLink
          title={`Invitation for ${made.email}`}
          link={made.link}
          onDone={() => setMade(null)}
        >
          {made.said} It works once, until{' '}
          {describeDay(toDay(new Date(made.expiresAt)))}, and only for this
          address. They join as {aRole(made.role)}.
        </CopyLink>
      ) : (
        <form
          noValidate
          onSubmit={(event) => void send(event)}
          className="max-w-2xl"
        >
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_9rem_auto] sm:items-start">
            <Field label="Email address" error={problem}>
              {(control) => (
                <input
                  {...control}
                  type="email"
                  inputMode="email"
                  autoComplete="off"
                  value={email}
                  maxLength={teamLimits.email}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    setProblem('');
                  }}
                  className={field}
                />
              )}
            </Field>
            <Field label="Role">
              {(control) => (
                <select
                  {...control}
                  value={role}
                  onChange={(event) =>
                    setRole(event.target.value as InvitedRole)
                  }
                  className={field}
                >
                  {roles.map((name) => (
                    <option key={name} value={name}>
                      {roleLabels[name]}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <button
              type="submit"
              disabled={busy}
              className={`${primaryButton} sm:mt-7`}
            >
              {busy ? 'Inviting…' : 'Invite'}
            </button>
          </div>
          <p className="mt-2 max-w-[65ch] text-xs leading-5 text-secondary">
            {roleLabels[role]}: {roleHints[role]}{' '}
            {mail.data === false
              ? "This site can't send email yet, so you get a link to send yourself."
              : mail.data
                ? 'They get an email, and you get the same link to send yourself.'
                : ''}
          </p>
        </form>
      )}

      {invitations.error && !invitations.data ? (
        <LoadProblem query={invitations} />
      ) : invitations.data?.length ? (
        <div>
          <h3 className="text-sm font-medium text-secondary">
            Waiting for an answer
          </h3>
          <ul className="mt-1 divide-y divide-white/10 border-y border-white/10">
            {invitations.data.map((invitation) => {
              const isOver = Date.parse(invitation.expiresAt) <= Date.now();
              return (
                <li
                  key={invitation.id}
                  className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5"
                >
                  <div className="min-w-0 flex-1 basis-48">
                    <p className="break-words text-sm text-primary">
                      {invitation.email}
                    </p>
                    <p className="text-xs leading-5 text-secondary">
                      {roleLabels[invitation.role]},{' '}
                      {isOver ? (
                        <span className="text-amber">
                          ran out. Invite them again for a new link
                        </span>
                      ) : (
                        `works until ${describeDay(toDay(new Date(invitation.expiresAt)))}`
                      )}
                    </p>
                  </div>
                  {canManage(team.role, invitation.role) ? (
                    <button
                      type="button"
                      aria-label={`Take back the invitation for ${invitation.email}`}
                      disabled={revokeInvitation.isPending}
                      onClick={() =>
                        revokeInvitation.mutate(invitation.id, {
                          onError: (error) =>
                            showToast(teamProblem(error), { tone: 'problem' }),
                          onSuccess: () =>
                            showToast('Taken back. The link is dead now.'),
                        })
                      }
                      className={quietButton}
                    >
                      Take back
                    </button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
