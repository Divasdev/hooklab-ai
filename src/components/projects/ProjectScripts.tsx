import { Plus } from 'lucide-react';

import { useProjectHooks } from '../../hooks/useProjects';
import { useScripts } from '../../hooks/useScripts';
import { cloudMessage } from '../../services/cloud';
import { Notice } from '../Notice';
import { ScriptItem } from '../scripts/ScriptList';
import { quietButton, secondaryButton, sectionTitle } from '../styles';
import { SkeletonRows } from '../ui/Skeleton';

/** The scripts of one video. Usually one, sometimes a second attempt. */
export function ProjectScripts({
  projectId,
  onNew,
}: {
  projectId: string;
  /** Starts a script, with the final hook when one is chosen. */
  onNew?: (hook: string) => void;
}) {
  const { data, error, isPending, refetch } = useScripts();
  const { data: hooks } = useProjectHooks(projectId);
  const final = hooks?.find(({ isSelected }) => isSelected)?.text ?? '';
  const scripts = data?.filter((script) => script.projectId === projectId);

  return (
    <section aria-labelledby="project-scripts" className="min-w-0">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-x-4">
        <h2 id="project-scripts" className={sectionTitle}>
          Script
        </h2>
        {onNew ? (
          <button
            type="button"
            onClick={() => onNew(final)}
            className={scripts?.length ? quietButton : secondaryButton}
          >
            <Plus size={16} aria-hidden="true" />
            {scripts?.length ? 'Another script' : 'Write script'}
          </button>
        ) : null}
      </div>
      {isPending ? (
        <SkeletonRows label="Loading the script" />
      ) : !scripts ? (
        <Notice
          action={
            <button
              type="button"
              onClick={() => void refetch()}
              className={quietButton}
            >
              Try again
            </button>
          }
        >
          {cloudMessage(error)}
        </Notice>
      ) : scripts.length === 0 ? (
        <p className="max-w-md py-2 text-sm leading-6 text-secondary">
          {final
            ? 'No script yet. It will open with your final hook.'
            : 'No script yet. Write one now, or pick a final hook first and the script opens with it.'}
        </p>
      ) : (
        <ul className="divide-y divide-white/10">
          {scripts.map((script) => (
            <ScriptItem key={script.id} script={script} />
          ))}
        </ul>
      )}
    </section>
  );
}
