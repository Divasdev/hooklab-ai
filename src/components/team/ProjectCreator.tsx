import { useEffect } from 'react';

import { teamCreatorStore, useTeamCreators } from '../../hooks/useAccountData';
import { useCan } from '../../hooks/useTeams';
import type { Project, ProjectChange } from '../../types/projects';
import { SelectField } from '../ui/SelectField';

/**
 * Which of the team's creators a project is for. Opening it switches to that
 * creator, so its hooks and scripts sound like them and not like the last one.
 */
export function ProjectCreator({
  project,
  onChange,
}: {
  project: Project;
  onChange: (change: ProjectChange) => void;
}) {
  const { data } = useTeamCreators();
  const canWrite = useCan()('work.write');
  const { creatorProfileId } = project;
  const isKnown = Boolean(data?.some(({ id }) => id === creatorProfileId));
  useEffect(() => {
    if (creatorProfileId && isKnown) teamCreatorStore.set(creatorProfileId);
  }, [creatorProfileId, isKnown]);

  if (!data || data.length < 2 || !canWrite) return null;
  return (
    <SelectField
      label="Made for"
      value={isKnown && creatorProfileId ? creatorProfileId : ''}
      options={data.map(({ id }) => id)}
      emptyLabel="No creator chosen"
      formatValue={(id) =>
        data.find((creator) => creator.id === id)?.dna.creator_name ||
        'No name yet'
      }
      onChange={(id) => onChange({ creatorProfileId: id || null })}
    />
  );
}
