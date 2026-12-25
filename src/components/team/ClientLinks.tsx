import { Link2 } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';

import { useLinks, useTeamWork } from '../../hooks/useTeamWork';
import { useCan } from '../../hooks/useTeams';
import { teamProblem } from '../../services/teamService';
import { linkDays, teamLimits, type WorkTarget } from '../../types/teams';
import { describeDay, toDay } from '../../utils/dates';
import { reviewLink } from '../../utils/secretLinks';
import { field, quietButton, secondaryButton, sectionTitle } from '../styles';
import { Field } from '../ui/Field';
import { CopyLink } from './CopyLink';
import { LinkList } from './LinkList';
import { LoadProblem } from './LoadProblem';

const tick = 'mt-1 h-4 w-4 shrink-0 accent-amber';

/**
 * Showing one project or script to a client who has no account. They see the
 * words of the scripts and nothing else of the team.
 */
export function ClientLinks({ target }: { target: WorkTarget }) {
  const allowed = useCan()('link.manage');
  const links = useLinks(allowed, target);
  const { createLink } = useTeamWork();
  const titleId = useId();
  const [writing, setWriting] = useState(false);
  const [clientName, setClientName] = useState('');
  const [days, setDays] = useState<number>(14);
  const [canComment, setCanComment] = useState(true);
  const [canApprove, setCanApprove] = useState(true);
  const [problem, setProblem] = useState('');
  const [made, setMade] = useState<{
    link: string;
    name: string;
    expiresAt: string;
  } | null>(null);
  if (!allowed) return null;

  const what = target.scriptId ? 'this script' : 'the scripts of this project';
  const create = (event: FormEvent): void => {
    event.preventDefault();
    const name = clientName.trim();
    if (!name) return setProblem('Write who the link is for.');
    createLink.mutate(
      { target, fields: { clientName: name, days, canComment, canApprove } },
      {
        onError: (error) => setProblem(teamProblem(error)),
        onSuccess: ({ token, expiresAt }) => {
          setMade({ link: reviewLink(token), name, expiresAt });
          setWriting(false);
          setClientName('');
        },
      },
    );
  };

  return (
    <section aria-labelledby={titleId} className="min-w-0">
      <h2 id={titleId} className={`${sectionTitle} mb-2`}>
        Client review
      </h2>
      {made ? (
        <CopyLink
          title={`Link for ${made.name}`}
          link={made.link}
          onDone={() => setMade(null)}
        >
          Whoever has it can open it, until{' '}
          {describeDay(toDay(new Date(made.expiresAt)))}. They need no account.
        </CopyLink>
      ) : writing ? (
        <form noValidate onSubmit={create} className="space-y-4">
          <Field label="Who is it for?" error={problem}>
            {(control) => (
              <input
                {...control}
                type="text"
                autoComplete="off"
                autoFocus
                value={clientName}
                maxLength={teamLimits.clientName}
                placeholder="A person or a company"
                onChange={(event) => {
                  setClientName(event.target.value);
                  setProblem('');
                }}
                className={field}
              />
            )}
          </Field>
          <Field label="The link works for">
            {(control) => (
              <select
                {...control}
                value={days}
                onChange={(event) => setDays(Number(event.target.value))}
                className={field}
              >
                {linkDays.map((count) => (
                  <option key={count} value={count}>
                    {count} days
                  </option>
                ))}
              </select>
            )}
          </Field>
          <fieldset>
            <legend className="text-sm font-medium text-secondary">
              Besides reading, they can
            </legend>
            <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2 text-sm leading-6 text-primary">
              <input
                type="checkbox"
                checked={canComment}
                onChange={(event) => setCanComment(event.target.checked)}
                className={tick}
              />
              Comment
            </label>
            <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2 text-sm leading-6 text-primary">
              <input
                type="checkbox"
                checked={canApprove}
                onChange={(event) => setCanApprove(event.target.checked)}
                className={tick}
              />
              Approve or ask for changes
            </label>
          </fieldset>
          <p className="text-xs leading-5 text-secondary">
            They see {what}: the words, text on screen and shots, as they are at
            that moment. Your ideas, notes and team comments stay inside.
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={createLink.isPending}
              className={secondaryButton}
            >
              {createLink.isPending ? 'Making it…' : 'Make the link'}
            </button>
            <button
              type="button"
              onClick={() => setWriting(false)}
              className={quietButton}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <>
          <p className="max-w-[60ch] text-sm leading-6 text-secondary">
            Let a client read {what} without an account.
          </p>
          <button
            type="button"
            onClick={() => setWriting(true)}
            className={`${secondaryButton} mt-3`}
          >
            <Link2 size={16} aria-hidden="true" />
            Make a client link
          </button>
        </>
      )}
      {links.error && !links.data ? (
        <div className="mt-4">
          <LoadProblem query={links} />
        </div>
      ) : links.data?.length ? (
        <div className="mt-4">
          <LinkList links={links.data} />
        </div>
      ) : null}
    </section>
  );
}
