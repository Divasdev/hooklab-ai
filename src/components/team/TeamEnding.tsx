import { useState } from 'react';

import { can } from '../../config/teamPermissions';
import { useAccountId } from '../../hooks/useAccountData';
import { nameOf, usePeople, useTeamActions } from '../../hooks/useTeams';
import { teamProblem } from '../../services/teamService';
import type { Team } from '../../types/teams';
import { showToast } from '../../utils/toast';
import { ConfirmButton } from '../ConfirmButton';
import { dangerButton, field, secondaryButton } from '../styles';
import { Dialog } from '../ui/Dialog';
import { Field } from '../ui/Field';

const heading = 'text-base font-semibold text-primary';
const words = 'mb-3 mt-1 max-w-[65ch] text-sm leading-6 text-secondary';
const fail = (error: unknown): void =>
  void showToast(teamProblem(error), { tone: 'problem' });

function DeleteTeam({ team, onClose }: { team: Team; onClose: () => void }) {
  const { remove } = useTeamActions();
  const [typed, setTyped] = useState('');
  const matches = typed.trim() === team.name.trim();
  const run = async (): Promise<void> => {
    try {
      await remove.mutateAsync();
      showToast(`“${team.name}” is deleted.`);
    } catch (error) {
      fail(error);
    }
  };
  return (
    <Dialog title={`Delete “${team.name}”?`} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (matches) void run();
        }}
      >
        <p className="text-sm leading-6 text-secondary">
          Its projects, hooks, scripts, plan, comments and creator profiles are
          deleted for everyone in it. This can't be undone. Copy what you want
          to keep to your own workspace first.
        </p>
        <div className="mt-4">
          <Field label={`Type “${team.name}” to go on`}>
            {(control) => (
              <input
                {...control}
                type="text"
                autoComplete="off"
                value={typed}
                onChange={(event) => setTyped(event.target.value)}
                className={field}
              />
            )}
          </Field>
        </div>
        <div className="mt-5 flex flex-wrap justify-end gap-3">
          <button type="button" onClick={onClose} className={secondaryButton}>
            Keep it
          </button>
          <button
            type="submit"
            disabled={!matches || remove.isPending}
            className={dangerButton}
          >
            {remove.isPending ? 'Deleting…' : 'Delete the team'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

/** Leaving, handing over, deleting: whatever this person's role allows. */
export function TeamEnding({ team }: { team: Team }) {
  const userId = useAccountId();
  const { data: people } = usePeople();
  const { leave, transfer } = useTeamActions();
  const [heir, setHeir] = useState('');
  const [deleting, setDeleting] = useState(false);
  const others = people?.filter(({ id }) => id !== userId) ?? [];
  const chosen = others.find(({ id }) => id === heir);

  if (!can(team.role, 'team.transfer')) {
    return (
      <div>
        <p className={words}>
          You lose access at once. What you wrote for the team stays with the
          team; your own workspace doesn't change.
        </p>
        <ConfirmButton
          label="Leave the team"
          question={`Leave “${team.name}”? To come back you need a new invitation.`}
          confirmLabel="Leave"
          disabled={leave.isPending}
          onConfirm={() => {
            leave
              .mutateAsync()
              .then(() => showToast(`You left “${team.name}”.`), fail);
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h3 className={heading}>Hand it over</h3>
        <p className={words}>
          {others.length > 0
            ? 'A team has one owner. The new one can remove you, and you stay as an admin. Do this before you leave the team or ask for your account to be deleted.'
            : 'A team has one owner. Once someone else is in the team, you can hand it to them.'}
        </p>
        {others.length > 0 ? (
          <div className="space-y-3">
            <select
              aria-label="New owner"
              value={heir}
              onChange={(event) => setHeir(event.target.value)}
              className={`${field} max-w-xs`}
            >
              <option value="">Choose the new owner</option>
              {others.map((person) => (
                <option key={person.id} value={person.id}>
                  {nameOf(person)}
                </option>
              ))}
            </select>
            {chosen ? (
              <ConfirmButton
                key={chosen.id}
                label="Hand over the team"
                question={`Make ${nameOf(chosen)} the owner of “${team.name}”? Only they can give it back.`}
                confirmLabel="Hand it over"
                disabled={transfer.isPending}
                onConfirm={() =>
                  transfer.mutate(chosen.id, {
                    onError: fail,
                    onSuccess: () => {
                      setHeir('');
                      showToast(
                        `${nameOf(chosen)} owns the team now. You are an admin.`,
                      );
                    },
                  })
                }
              />
            ) : null}
          </div>
        ) : null}
      </div>
      <div>
        <h3 className={heading}>Delete the team</h3>
        <p className={words}>
          Everything in it goes, for everyone. Nobody's own workspace changes.
        </p>
        <button
          type="button"
          onClick={() => setDeleting(true)}
          className={dangerButton}
        >
          Delete the team…
        </button>
      </div>
      {deleting ? (
        <DeleteTeam team={team} onClose={() => setDeleting(false)} />
      ) : null}
    </div>
  );
}
