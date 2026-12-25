import { useState } from 'react';

import { can, canManage } from '../../config/teamPermissions';
import { roleLabels } from '../../data/teams';
import { useAccountId } from '../../hooks/useAccountData';
import { nameOf, usePeople, useTeamActions } from '../../hooks/useTeams';
import { teamProblem } from '../../services/teamService';
import {
  invitedRoles,
  type InvitedRole,
  type Team,
  type TeamPerson,
} from '../../types/teams';
import { showToast } from '../../utils/toast';
import { field, quietButton } from '../styles';
import { Avatar } from '../ui/Avatar';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { SkeletonRows } from '../ui/Skeleton';
import { LoadProblem } from './LoadProblem';

const fail = (error: unknown): void =>
  void showToast(teamProblem(error), { tone: 'problem' });

/** What someone made as an admin stops with that role; the database does it. */
const adminEnds =
  'Invitations and client links they made stop working at once.';

function Person({ person, team }: { person: TeamPerson; team: Team }) {
  const isMe = person.id === useAccountId();
  const { setRole, removePerson } = useTeamActions();
  const [asking, setAsking] = useState<'remove' | InvitedRole | null>(null);
  const name = nameOf(person);
  const managed = !isMe && canManage(team.role, person.role);
  const roles = invitedRoles.filter(
    (role) => role !== 'admin' || can(team.role, 'admin.manage'),
  );

  const change = (role: InvitedRole): void =>
    setRole.mutate(
      { member: person.id, role },
      {
        onError: fail,
        onSuccess: () =>
          showToast(`${name}: ${roleLabels[role].toLowerCase()} from now on.`),
        onSettled: () => setAsking(null),
      },
    );

  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
      <Avatar name={name} size={36} />
      <div className="min-w-0 flex-1 basis-40">
        <p className="break-words text-sm font-medium text-primary">
          {name}
          {isMe ? <span className="text-secondary"> (you)</span> : null}
        </p>
        {person.email && person.email !== name ? (
          <p className="break-words text-xs leading-5 text-secondary">
            {person.email}
          </p>
        ) : null}
      </div>
      {managed ? (
        <div className="flex items-center gap-2">
          <select
            aria-label={`Role of ${name}`}
            value={person.role}
            disabled={setRole.isPending}
            onChange={(event) => {
              const role = event.target.value as InvitedRole;
              if (person.role === 'admin') setAsking(role);
              else change(role);
            }}
            className={`${field} !w-28`}
          >
            {roles.map((role) => (
              <option key={role} value={role}>
                {roleLabels[role]}
              </option>
            ))}
          </select>
          <button
            type="button"
            aria-label={`Remove ${name}`}
            onClick={() => setAsking('remove')}
            className={quietButton}
          >
            Remove
          </button>
        </div>
      ) : (
        <span className="text-sm text-secondary">
          {roleLabels[person.role]}
        </span>
      )}

      {asking === 'remove' ? (
        <ConfirmDialog
          title={`Remove ${name}?`}
          confirmLabel={removePerson.isPending ? 'Removing…' : 'Remove'}
          busy={removePerson.isPending}
          onClose={() => setAsking(null)}
          onConfirm={() =>
            removePerson.mutate(person.id, {
              onError: fail,
              onSuccess: () => showToast(`${name} is no longer in the team.`),
              onSettled: () => setAsking(null),
            })
          }
        >
          {`They lose access to “${team.name}” at once. What they wrote stays in the team.${
            person.role === 'admin' ? ` ${adminEnds}` : ''
          }`}
        </ConfirmDialog>
      ) : asking ? (
        <ConfirmDialog
          title={`Make ${name} ${asking === 'editor' ? 'an editor' : 'a viewer'}?`}
          confirmLabel="Change role"
          busy={setRole.isPending}
          onClose={() => setAsking(null)}
          onConfirm={() => change(asking)}
        >
          {`They are an admin now. ${adminEnds}`}
        </ConfirmDialog>
      ) : null}
    </li>
  );
}

/** Everyone in the team. Roles change here, for those who may change them. */
export function TeamPeople({ team }: { team: Team }) {
  const people = usePeople();
  if (people.isPending) return <SkeletonRows label="Loading the people" />;
  if (!people.data) return <LoadProblem query={people} />;
  return (
    <ul className="divide-y divide-white/10 border-y border-white/10">
      {people.data.map((person) => (
        <Person key={person.id} person={person} team={team} />
      ))}
    </ul>
  );
}
