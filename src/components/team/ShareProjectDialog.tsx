import { useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';

import { can as roleCan } from '../../config/teamPermissions';
import { projectPath } from '../../config/routes';
import { useAccountId, useTeamId } from '../../hooks/useAccountData';
import {
  nameOf,
  useCan,
  useCopyProject,
  useOpenWorkspace,
  useTeams,
} from '../../hooks/useTeams';
import { cloudKeys } from '../../lib/queryClient';
import { listPeople, teamProblem } from '../../services/teamService';
import type { Project } from '../../types/projects';
import { showToast } from '../../utils/toast';
import { Notice } from '../Notice';
import { field, primaryButton, quietButton } from '../styles';
import { Dialog } from '../ui/Dialog';
import { Field } from '../ui/Field';

const listNames = (names: string[]): string =>
  names.length < 2
    ? (names[0] ?? '')
    : names.length <= 4
      ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
      : `${names.slice(0, 3).join(', ')} and ${names.length - 3} others`;

/**
 * Bringing a project into a team or back out. Nothing is shared by itself: this
 * says who will see what, and it only happens with the button at the end.
 */
export function ShareProjectDialog({
  project,
  onClose,
  onMoved,
}: {
  project: Project;
  onClose: () => void;
  /** The project isn't in this workspace any more. */
  onMoved?: () => void;
}) {
  const userId = useAccountId();
  const teamId = useTeamId();
  const { data: teams } = useTeams();
  const can = useCan();
  const open = useOpenWorkspace();
  const copy = useCopyProject();
  // "" is one's own workspace.
  const targets = [
    ...(teamId ? [{ id: '', name: 'Your own workspace' }] : []),
    ...(teams ?? []).filter(
      ({ id, role }) => id !== teamId && roleCan(role, 'project.copyIn'),
    ),
  ];
  const [target, setTarget] = useState(targets[0]?.id ?? '');
  const [move, setMove] = useState(false);
  const [problem, setProblem] = useState('');
  const { data: people } = useQuery({
    queryKey: cloudKeys.people(`${userId}/${target}`),
    queryFn: () => listPeople(target),
    enabled: Boolean(target),
  });
  const targetName = targets.find(({ id }) => id === target)?.name ?? '';
  const others = people?.filter(({ id }) => id !== userId).map(nameOf);
  const mayMove = can('project.remove');

  const run = (event: FormEvent): void => {
    event.preventDefault();
    setProblem('');
    copy.mutate(
      { projectId: project.id, target: target || null, move },
      {
        onError: (error) => setProblem(teamProblem(error)),
        onSuccess: (id) => {
          showToast(
            `“${project.title}” is ${move ? 'moved' : 'copied'} to ${target ? `“${targetName}”` : 'your own workspace'}.`,
            {
              action: {
                label: 'Open it there',
                run: () => open(target || null, projectPath(id)),
              },
            },
          );
          onClose();
          if (move) onMoved?.();
        },
      },
    );
  };

  const choice = (value: boolean, label: string, text: string) => (
    <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2 text-sm leading-6 text-primary">
      <input
        type="radio"
        name="how"
        checked={move === value}
        onChange={() => setMove(value)}
        className="mt-1 h-4 w-4 shrink-0 accent-amber"
      />
      <span>
        {label}
        <span className="block text-secondary">{text}</span>
      </span>
    </label>
  );

  return (
    <Dialog
      title={
        teamId ? `Take out “${project.title}”` : `Share “${project.title}”`
      }
      onClose={onClose}
    >
      <form noValidate onSubmit={run} className="space-y-4 pt-1">
        <Field label="Where to?">
          {(control) => (
            <select
              {...control}
              value={target}
              onChange={(event) => setTarget(event.target.value)}
              className={field}
            >
              {targets.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          )}
        </Field>
        <fieldset>
          <legend className="text-sm font-medium text-secondary">How?</legend>
          {choice(
            false,
            'Copy it',
            teamId
              ? 'The team keeps its project. The two go separate ways from here.'
              : 'Yours stays private. The two go separate ways from here.',
          )}
          {mayMove
            ? choice(
                true,
                'Move it',
                teamId
                  ? 'It leaves the team, with its tasks, comments, approvals and client links.'
                  : 'It leaves your own workspace and belongs to the team.',
              )
            : null}
        </fieldset>
        <div className="rounded-lg bg-surface-elevated p-4 text-sm leading-6 text-secondary">
          <p className="font-semibold text-primary">
            {!target
              ? 'Only you will see it'
              : !others
                ? `Everyone in “${targetName}” will see it`
                : others.length === 0
                  ? `For now only you are in “${targetName}”`
                  : `${listNames(others)} will see it`}
          </p>
          <p className="mt-1">
            It takes along the idea and notes, all hooks, scripts with their
            earlier versions, filming notes, research, planned days and post
            texts.
            {teamId
              ? ' Tasks, comments and approvals are not copied.'
              : ' People who join later see it too. Results you added stay with you.'}
          </p>
        </div>
        {problem ? <Notice>{problem}</Notice> : null}
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" onClick={onClose} className={quietButton}>
            Cancel
          </button>
          <button
            type="submit"
            disabled={copy.isPending || targets.length === 0}
            className={primaryButton}
          >
            {copy.isPending
              ? 'Working…'
              : move
                ? target
                  ? 'Move to the team'
                  : 'Move to my workspace'
                : target
                  ? 'Copy to the team'
                  : 'Copy to my workspace'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
