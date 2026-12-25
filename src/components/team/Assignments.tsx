import { Plus, Trash2 } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';

import { can as roleCan } from '../../config/teamPermissions';
import { projectPath } from '../../config/routes';
import { useAccountId } from '../../hooks/useAccountData';
import { useAssignments, useTeamWork } from '../../hooks/useTeamWork';
import { nameOf, useCan, useNames, usePeople } from '../../hooks/useTeams';
import { teamProblem } from '../../services/teamService';
import { teamLimits, type Assignment } from '../../types/teams';
import { describeDay, toDay } from '../../utils/dates';
import { showToast } from '../../utils/toast';
import {
  field,
  plainIconButton,
  quietButton,
  secondaryButton,
  sectionTitle,
} from '../styles';
import { DayInput } from '../ui/DayInput';
import { Field } from '../ui/Field';
import { SkeletonRows } from '../ui/Skeleton';
import { LoadProblem } from './LoadProblem';

const fail = (error: unknown): void =>
  void showToast(teamProblem(error), { tone: 'problem' });

/** One piece of work: what, who, by when, and whether it is done. */
export function AssignmentRow({
  assignment,
  projectTitle,
}: {
  assignment: Assignment;
  /** Where it is not on the project's own page. */
  projectTitle?: string;
}) {
  const { changeAssignment, removeAssignment } = useTeamWork();
  const writes = useCan()('assignment.write');
  const who = useNames();
  const { id, title, assigneeId, dueDay, doneAt } = assignment;
  const isLate = !doneAt && dueDay !== null && dueDay < toDay();
  const mark = (done: boolean): void =>
    changeAssignment.mutate(
      { id, change: { doneAt: done ? new Date().toISOString() : null } },
      {
        onError: fail,
        onSuccess: () => {
          if (!done) return;
          showToast(`“${title}” is done.`, {
            action: { label: 'Undo', run: () => mark(false) },
          });
        },
      },
    );

  return (
    <li className="flex items-start gap-1 py-1.5">
      <label
        className={`flex min-h-11 min-w-0 flex-1 items-start gap-3 py-2 ${writes ? 'cursor-pointer' : ''}`}
      >
        <input
          type="checkbox"
          checked={doneAt !== null}
          disabled={!writes || changeAssignment.isPending}
          onChange={(event) => mark(event.target.checked)}
          className="mt-1 h-4 w-4 shrink-0 accent-amber"
        />
        <span className="min-w-0">
          <span
            className={`block break-words text-sm leading-6 ${doneAt ? 'text-secondary line-through' : 'text-primary'}`}
          >
            {title}
          </span>
          <span className="block text-xs leading-5 text-secondary">
            {assigneeId ? who(assigneeId) : 'Nobody yet'}
            {dueDay ? (
              <span className={isLate ? 'text-amber' : ''}>
                , {isLate ? 'was due' : 'due'} {describeDay(dueDay)}
              </span>
            ) : null}
          </span>
        </span>
      </label>
      {projectTitle ? (
        <Link
          to={projectPath(assignment.projectId)}
          className={`${quietButton} max-w-[40%]`}
        >
          <span className="truncate">{projectTitle}</span>
        </Link>
      ) : writes ? (
        <button
          type="button"
          aria-label={`Delete the task “${title}”`}
          disabled={removeAssignment.isPending}
          onClick={() =>
            removeAssignment.mutate(id, {
              onError: fail,
              onSuccess: () => showToast('Task deleted.'),
            })
          }
          className={plainIconButton}
        >
          <Trash2 size={16} aria-hidden="true" />
        </button>
      ) : null}
    </li>
  );
}

/** Who does what on this project, and by when. */
export function Assignments({ projectId }: { projectId: string }) {
  const assignments = useAssignments(projectId);
  const { data: people } = usePeople();
  const { assign } = useTeamWork();
  const userId = useAccountId();
  const writes = useCan()('assignment.write');
  const titleId = useId();
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [assignee, setAssignee] = useState('');
  const [dueDay, setDueDay] = useState('');
  const [problem, setProblem] = useState('');
  // The database refuses work for someone who only reads.
  const workers =
    people?.filter(({ role }) => roleCan(role, 'work.write')) ?? [];

  const add = (event: FormEvent): void => {
    event.preventDefault();
    if (!title.trim()) return setProblem('Write what has to be done.');
    assign.mutate(
      {
        projectId,
        fields: {
          title: title.trim(),
          assigneeId: assignee || null,
          dueDay: dueDay || null,
        },
      },
      {
        onError: (error) => setProblem(teamProblem(error)),
        onSuccess: () => {
          setTitle('');
          setAssignee('');
          setDueDay('');
          setAdding(false);
        },
      },
    );
  };

  return (
    <section aria-labelledby={titleId} className="min-w-0">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-x-4">
        <h2 id={titleId} className={sectionTitle}>
          Tasks
        </h2>
        {writes && !adding ? (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className={quietButton}
          >
            <Plus size={16} aria-hidden="true" />
            Add a task
          </button>
        ) : null}
      </div>
      {assignments.isPending ? (
        <SkeletonRows rows={2} label="Loading the tasks" />
      ) : !assignments.data ? (
        <LoadProblem query={assignments} />
      ) : assignments.data.length > 0 ? (
        <ul className="divide-y divide-white/10">
          {[...assignments.data]
            .sort(
              (a, b) => Number(Boolean(a.doneAt)) - Number(Boolean(b.doneAt)),
            )
            .map((assignment) => (
              <AssignmentRow key={assignment.id} assignment={assignment} />
            ))}
        </ul>
      ) : adding ? null : (
        <p className="max-w-md py-2 text-sm leading-6 text-secondary">
          Nothing to do yet.
          {writes
            ? ' A task says what is needed, who does it and by when.'
            : ''}
        </p>
      )}
      {adding ? (
        <form noValidate onSubmit={add} className="mt-3 max-w-2xl space-y-4">
          <Field label="What has to be done?" error={problem}>
            {(control) => (
              <input
                {...control}
                type="text"
                autoFocus
                autoComplete="off"
                value={title}
                maxLength={teamLimits.assignment}
                placeholder="Film the kitchen shots"
                onChange={(event) => {
                  setTitle(event.target.value);
                  setProblem('');
                }}
                className={field}
              />
            )}
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Who does it?">
              {(control) => (
                <select
                  {...control}
                  value={assignee}
                  onChange={(event) => setAssignee(event.target.value)}
                  className={field}
                >
                  <option value="">Nobody yet</option>
                  {workers.map((person) => (
                    <option key={person.id} value={person.id}>
                      {nameOf(person)}
                      {person.id === userId ? ' (you)' : ''}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Field label="Due day" optional>
              {(control) => (
                <DayInput
                  {...control}
                  value={dueDay}
                  onChange={setDueDay}
                  className={field}
                />
              )}
            </Field>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={assign.isPending}
              className={secondaryButton}
            >
              {assign.isPending ? 'Adding…' : 'Add the task'}
            </button>
            <button
              type="button"
              onClick={() => {
                setAdding(false);
                setProblem('');
              }}
              className={quietButton}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : null}
    </section>
  );
}
