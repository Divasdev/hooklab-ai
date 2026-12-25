import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';

import { projectPath } from '../../config/routes';
import { useProject, useProjectHooks } from '../../hooks/useProjects';
import type { Project } from '../../types/projects';
import type { ScriptContent } from '../../types/scripts';
import { ProjectPicker } from '../projects/ProjectPicker';
import { primaryButton, quietButton, textLink } from '../styles';

/** The project a script belongs to, and a way to change it. */
export function ScriptProject({
  projectId,
  script,
  busy,
  onChange,
}: {
  projectId: string | null;
  script: ScriptContent;
  busy: boolean;
  onChange: (projectId: string | null) => void;
}) {
  const [choosing, setChoosing] = useState(false);
  const close = useCallback(() => setChoosing(false), []);
  const { data: project } = useProject(projectId ?? undefined);

  return (
    <div className="text-sm leading-6 text-secondary">
      {projectId ? (
        <p>
          Part of{' '}
          <Link to={projectPath(projectId)} className={textLink}>
            {project?.title ?? 'your project'}
          </Link>
        </p>
      ) : (
        <p>Not in a project yet.</p>
      )}
      <div className="-mx-2 flex flex-wrap">
        <button
          type="button"
          disabled={busy}
          onClick={() => setChoosing(true)}
          className={quietButton}
        >
          {projectId ? 'Move to another' : 'Add to a project'}
        </button>
        {projectId ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => onChange(null)}
            className={quietButton}
          >
            Take it out
          </button>
        ) : null}
      </div>
      {choosing ? (
        <ProjectPicker
          title="Which project is this script for?"
          newProject={{
            platform: script.platform,
            originalIdea: script.brief.idea || script.title,
          }}
          onClose={close}
          onPick={(picked: Project) => {
            setChoosing(false);
            if (picked.id !== projectId) onChange(picked.id);
          }}
        />
      ) : null}
    </div>
  );
}

/** Asks what to do when the project's final hook is not the one used here. */
export function HookChange({
  projectId,
  script,
  onReplace,
  onKeep,
}: {
  projectId: string;
  script: ScriptContent;
  onReplace: (hook: string) => void;
  onKeep: (hook: string) => void;
}) {
  const { data } = useProjectHooks(projectId);
  const final = data?.find(({ isSelected }) => isSelected)?.text;
  const { hook, keptHook } = script.brief;
  if (!final || final === hook || final === keptHook) return null;

  return (
    <section
      aria-label="The project has another final hook"
      className="mt-5 rounded-lg bg-surface-elevated p-4"
    >
      <p className="text-sm leading-6 text-secondary">
        {hook
          ? 'The project’s final hook is now a different one:'
          : 'The project has a final hook:'}
      </p>
      <p className="mt-1 break-words text-base font-medium leading-7 text-primary">
        “{final}”
      </p>
      <div className="mt-3 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => onReplace(final)}
          className={primaryButton}
        >
          Open the script with it
        </button>
        <button
          type="button"
          onClick={() => onKeep(final)}
          className={quietButton}
        >
          Keep my opening
        </button>
      </div>
    </section>
  );
}
