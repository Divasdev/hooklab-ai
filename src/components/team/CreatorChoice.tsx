import { useId } from 'react';

import {
  teamCreatorStore,
  useTeamCreator,
  useTeamCreators,
} from '../../hooks/useAccountData';
import { field, fieldLabel } from '../styles';

/**
 * Whose Creator DNA new ideas, hooks and scripts use, in a team that works for
 * several creators. With one creator there is nothing to choose.
 */
export function CreatorChoice({ label = 'Writing for' }: { label?: string }) {
  const id = useId();
  const { data } = useTeamCreators();
  const current = useTeamCreator();
  if (!current || !data || data.length < 2) return null;
  return (
    <div>
      <label htmlFor={id} className={fieldLabel}>
        {label}
      </label>
      <select
        id={id}
        value={current.id}
        onChange={(event) => teamCreatorStore.set(event.target.value)}
        className={field}
      >
        {data.map(({ id: creatorId, dna }, index) => (
          <option key={creatorId} value={creatorId}>
            {dna.creator_name || `Creator ${index + 1}`}
          </option>
        ))}
      </select>
    </div>
  );
}
