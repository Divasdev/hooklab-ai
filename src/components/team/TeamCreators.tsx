import { Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';

import { useTeamCreator, useTeamCreators } from '../../hooks/useAccountData';
import { useCreatorActions } from '../../hooks/useTeams';
import { teamProblem } from '../../services/teamService';
import { teamLimits } from '../../types/teams';
import { dnaMax } from '../../utils/dnaForm';
import { showToast } from '../../utils/toast';
import { ConfirmButton } from '../ConfirmButton';
import { field, quietButton, secondaryButton } from '../styles';
import { Field } from '../ui/Field';
import { CreatorChoice } from './CreatorChoice';

/** The creators a team makes videos for: choose, add, remove. */
export function TeamCreators({ mayManage }: { mayManage: boolean }) {
  const { data } = useTeamCreators();
  const current = useTeamCreator();
  const { add, remove } = useCreatorActions();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [problem, setProblem] = useState('');
  if (!data || !current) return null;
  const currentName = current.dna.creator_name || 'this creator';

  const save = (event: FormEvent): void => {
    event.preventDefault();
    if (!name.trim()) return setProblem('Write the name first.');
    add.mutate(name.trim(), {
      onError: (error) => setProblem(teamProblem(error)),
      onSuccess: () => {
        setName('');
        setAdding(false);
        showToast('Added. Now fill in what you know about them.');
      },
    });
  };

  return (
    <div className="mt-6 max-w-2xl space-y-3">
      <CreatorChoice label="Creator" />
      {!mayManage ? (
        <p className="text-sm leading-6 text-secondary">
          Only admins change this. New hooks and ideas in the team use it.
        </p>
      ) : adding ? (
        <form noValidate onSubmit={save} className="space-y-3">
          <Field label="Name of the new creator" error={problem}>
            {(control) => (
              <input
                {...control}
                type="text"
                autoFocus
                autoComplete="off"
                value={name}
                maxLength={dnaMax.creator_name}
                onChange={(event) => {
                  setName(event.target.value);
                  setProblem('');
                }}
                className={field}
              />
            )}
          </Field>
          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={add.isPending}
              className={secondaryButton}
            >
              {add.isPending ? 'Adding…' : 'Add'}
            </button>
            <button
              type="button"
              onClick={() => setAdding(false)}
              className={quietButton}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          {data.length < teamLimits.profiles ? (
            <button
              type="button"
              onClick={() => setAdding(true)}
              className={secondaryButton}
            >
              <Plus size={16} aria-hidden="true" />
              Add a creator
            </button>
          ) : null}
          {data.length > 1 ? (
            <ConfirmButton
              key={current.id}
              label="Delete this creator"
              question={`Delete the Creator DNA of ${currentName}? Projects made for them stay.`}
              confirmLabel="Delete"
              disabled={remove.isPending}
              onConfirm={() =>
                remove.mutate(current.id, {
                  onError: (error) =>
                    showToast(teamProblem(error), { tone: 'problem' }),
                  onSuccess: () => showToast(`${currentName} is deleted.`),
                })
              }
            />
          ) : null}
        </div>
      )}
    </div>
  );
}
