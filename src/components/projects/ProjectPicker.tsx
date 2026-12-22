import { Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';

import { useProjectActions, useProjects } from '../../hooks/useProjects';
import { cloudMessage } from '../../services/cloud';
import {
  projectLimits,
  type Project,
  type ProjectFields,
} from '../../types/projects';
import { titleFrom } from '../../utils/projects';
import { Notice } from '../Notice';
import { field, primaryButton, quietButton, secondaryButton } from '../styles';
import { Dialog } from '../ui/Dialog';
import { Field } from '../ui/Field';
import { SkeletonRows } from '../ui/Skeleton';

interface ProjectPickerProps {
  title: string;
  /** What a project made here starts with. */
  newProject: Pick<ProjectFields, 'platform' | 'originalIdea'>;
  onPick: (project: Project) => void;
  onClose: () => void;
}

/** Choose a project, or make one on the spot. */
export function ProjectPicker({
  title,
  newProject,
  onPick,
  onClose,
}: ProjectPickerProps) {
  const { data, error, isPending, refetch } = useProjects();
  const { create } = useProjectActions();
  const [query, setQuery] = useState('');
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState(() => titleFrom(newProject.originalIdea));

  const projects = (data ?? []).filter((project) => !project.archivedAt);
  const visible = projects.filter((project) =>
    project.title
      .toLocaleLowerCase()
      .includes(query.trim().toLocaleLowerCase()),
  );

  const makeProject = (event: FormEvent): void => {
    event.preventDefault();
    // A dialog inside another form must not submit that one as well.
    event.stopPropagation();
    if (!name.trim() || create.isPending) return;
    create.mutate(
      {
        title: name,
        description: '',
        contentType: 'talking_head',
        notes: '',
        platform: newProject.platform,
        originalIdea: newProject.originalIdea.slice(0, projectLimits.idea),
      },
      { onSuccess: onPick },
    );
  };

  return (
    <Dialog title={title} onClose={onClose}>
      {naming || (data && projects.length === 0) ? (
        <form onSubmit={makeProject} className="space-y-4 pt-1">
          <Field label="Name of the new project">
            {(control) => (
              <input
                {...control}
                type="text"
                value={name}
                maxLength={projectLimits.title}
                onChange={(event) => setName(event.target.value)}
                className={field}
              />
            )}
          </Field>
          {create.error ? <Notice>{cloudMessage(create.error)}</Notice> : null}
          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={!name.trim() || create.isPending}
              className={primaryButton}
            >
              {create.isPending ? 'Creating…' : 'Create project'}
            </button>
            {projects.length > 0 ? (
              <button
                type="button"
                onClick={() => setNaming(false)}
                className={quietButton}
              >
                Choose an existing one
              </button>
            ) : null}
          </div>
        </form>
      ) : (
        <>
          <button
            type="button"
            onClick={() => setNaming(true)}
            className={`${secondaryButton} w-full`}
          >
            <Plus size={16} aria-hidden="true" />
            New project
          </button>
          {projects.length > 6 ? (
            <input
              type="search"
              aria-label="Search projects"
              placeholder="Search projects"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className={`${field} mt-3`}
            />
          ) : null}
          <div className="mt-3">
            {error && !data ? (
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
            ) : isPending ? (
              <SkeletonRows label="Loading projects" />
            ) : visible.length === 0 ? (
              <p className="py-4 text-sm text-secondary">
                No project has that name.
              </p>
            ) : (
              <ul className="divide-y divide-white/10 border-y border-white/10">
                {visible.map((project) => (
                  <li key={project.id}>
                    <button
                      type="button"
                      onClick={() => onPick(project)}
                      className="min-h-14 w-full px-1 py-2.5 text-left transition-colors hover:text-cyan focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-amber"
                    >
                      <span className="block truncate text-sm font-medium">
                        {project.title}
                      </span>
                      <span className="block text-xs text-secondary">
                        {project.platform}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </Dialog>
  );
}
