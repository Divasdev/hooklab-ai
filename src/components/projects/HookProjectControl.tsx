import { Check, FolderPlus, Star } from 'lucide-react';
import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { projectPath } from '../../config/routes';
import {
  useProject,
  useProjectActions,
  useProjectHooks,
} from '../../hooks/useProjects';
import { cloudMessage } from '../../services/cloud';
import type { NewProjectHook, ProjectRef } from '../../types/projects';
import { showToast } from '../../utils/toast';
import { quietButton } from '../styles';
import { ProjectPicker } from './ProjectPicker';

interface HookProjectControlProps {
  hook: NewProjectHook;
  /** The project these results were made for. Without one, it asks. */
  projectId: string | null;
}

/** Puts a hook in a project and marks it as the one to film. */
export function HookProjectControl({
  hook,
  projectId,
}: HookProjectControlProps) {
  const navigate = useNavigate();
  const [choosing, setChoosing] = useState(false);
  const close = useCallback(() => setChoosing(false), []);
  const { data: project } = useProject(projectId ?? undefined);
  const { data: hooks } = useProjectHooks(projectId ?? undefined);
  const { addHook, selectHook } = useProjectActions();
  const kept = hooks?.find(({ text }) => text === hook.text);

  const add = (target: ProjectRef): void =>
    addHook.mutate(
      { projectId: target.id, hook },
      {
        onSuccess: () => {
          if (target.id === projectId) return;
          showToast(`Added to "${target.title}".`, {
            action: {
              label: 'Open project',
              run: () => void navigate(projectPath(target.id)),
            },
          });
        },
        onError: (error) => showToast(cloudMessage(error), { tone: 'problem' }),
      },
    );

  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-1">
      {project && kept ? (
        <>
          <span className="inline-flex min-h-11 items-center gap-2 px-2 text-sm text-secondary">
            <Check size={16} aria-hidden="true" className="text-cyan" />
            In this project
          </span>
          <button
            type="button"
            aria-pressed={kept.isSelected}
            disabled={selectHook.isPending}
            onClick={() =>
              selectHook.mutate(
                {
                  projectId: project.id,
                  hookId: kept.isSelected ? null : kept.id,
                },
                {
                  onError: (error) =>
                    showToast(cloudMessage(error), { tone: 'problem' }),
                },
              )
            }
            className={`${quietButton} ${kept.isSelected ? 'font-semibold text-amber' : ''}`}
          >
            <Star
              size={16}
              aria-hidden="true"
              className={kept.isSelected ? 'fill-amber' : ''}
            />
            {kept.isSelected ? 'Final hook' : 'Make it the final hook'}
          </button>
        </>
      ) : (
        <button
          type="button"
          disabled={addHook.isPending}
          onClick={() => (project ? add(project) : setChoosing(true))}
          className={`${quietButton} max-w-full`}
        >
          <FolderPlus size={16} aria-hidden="true" className="shrink-0" />
          <span className="truncate">
            {addHook.isPending
              ? 'Adding…'
              : project
                ? `Add to ${project.title}`
                : 'Add to a project'}
          </span>
        </button>
      )}
      {choosing ? (
        <ProjectPicker
          title="Add this hook to a project"
          newProject={{ originalIdea: hook.text, platform: hook.platform }}
          onClose={close}
          onPick={(target) => {
            setChoosing(false);
            add(target);
          }}
        />
      ) : null}
    </div>
  );
}
