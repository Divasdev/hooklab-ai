import { FolderOpen } from 'lucide-react';
import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';

import { projectPath } from '../../config/routes';
import type { Project, ProjectFields } from '../../types/projects';
import { textLink } from '../styles';
import { ProjectPicker } from './ProjectPicker';

interface ActiveProjectProps {
  projectId: string | null;
  title?: string;
  newProject: Pick<ProjectFields, 'platform' | 'originalIdea'>;
  /** The heading of the list to choose from. */
  question?: string;
  onChange: (project: Project | null) => void;
}

const action = `${textLink} -my-3 inline-flex min-h-11 items-center`;

/** Which project the next hooks go to, always in sight while writing. */
export function ActiveProject({
  projectId,
  title,
  newProject,
  question = 'Which project are these hooks for?',
  onChange,
}: ActiveProjectProps) {
  const [choosing, setChoosing] = useState(false);
  const close = useCallback(() => setChoosing(false), []);

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      {projectId ? (
        <>
          <span className="inline-flex min-w-0 items-center gap-2 text-primary">
            <FolderOpen
              size={16}
              aria-hidden="true"
              className="shrink-0 text-amber"
            />
            <span className="min-w-0">
              Writing for{' '}
              <Link
                to={projectPath(projectId)}
                className="break-words font-semibold underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
              >
                {title ?? 'your project'}
              </Link>
            </span>
          </span>
          <button
            type="button"
            onClick={() => setChoosing(true)}
            className={action}
          >
            Switch
          </button>
          <button
            type="button"
            onClick={() => onChange(null)}
            className={action}
          >
            Leave project
          </button>
        </>
      ) : (
        <>
          <span>Not in a project.</span>
          <button
            type="button"
            onClick={() => setChoosing(true)}
            className={action}
          >
            Choose one
          </button>
        </>
      )}
      {choosing ? (
        <ProjectPicker
          title={question}
          newProject={newProject}
          onClose={close}
          onPick={(project) => {
            setChoosing(false);
            onChange(project);
          }}
        />
      ) : null}
    </div>
  );
}
