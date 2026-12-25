import { useState, type FormEvent } from 'react';

import { useCreateTeam, useOpenWorkspace } from '../../hooks/useTeams';
import { cloudMessage } from '../../services/cloud';
import { teamLimits } from '../../types/teams';
import { field, primaryButton } from '../styles';
import { Field } from '../ui/Field';

/** The name is all a team needs. It opens as soon as it exists. */
export function StartTeam() {
  const create = useCreateTeam();
  const open = useOpenWorkspace();
  const [name, setName] = useState('');
  const [problem, setProblem] = useState('');

  const start = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (!name.trim()) return setProblem('Give the team a name first.');
    try {
      open(await create.mutateAsync(name.trim()), '/team');
    } catch (error) {
      setProblem(cloudMessage(error));
    }
  };

  return (
    <form
      noValidate
      onSubmit={(event) => void start(event)}
      className="max-w-md"
    >
      <Field
        label="Name of the team"
        hint="Everyone you invite sees it. You can change it later."
        error={problem}
        count={{ length: name.length, max: teamLimits.name }}
      >
        {(control) => (
          <input
            {...control}
            type="text"
            autoComplete="off"
            value={name}
            maxLength={teamLimits.name}
            placeholder="Your channel, studio or agency"
            onChange={(event) => {
              setName(event.target.value);
              setProblem('');
            }}
            className={field}
          />
        )}
      </Field>
      <button
        type="submit"
        disabled={create.isPending}
        className={`${primaryButton} mt-4`}
      >
        {create.isPending ? 'Starting…' : 'Start the team'}
      </button>
    </form>
  );
}
