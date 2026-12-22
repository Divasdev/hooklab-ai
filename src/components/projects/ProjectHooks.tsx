import { Check, Copy, Star, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';

import { useHookActions } from '../../hooks/useHookActions';
import { useProjectActions, useProjectHooks } from '../../hooks/useProjects';
import { cloudMessage } from '../../services/cloud';
import type { ProjectHook } from '../../types/projects';
import { showToast } from '../../utils/toast';
import { Notice } from '../Notice';
import { iconButton, quietButton } from '../styles';
import { SkeletonRows } from '../ui/Skeleton';

const fail = (error: unknown): void =>
  showToast(cloudMessage(error), { tone: 'problem' });

function HookRow({
  hook,
  projectId,
}: {
  hook: ProjectHook;
  projectId: string;
}) {
  const { selectHook, removeHook, addHook } = useProjectActions();
  const actions = useHookActions(hook);

  // This row is gone by the time either of these finishes.
  const putBack = async (): Promise<void> => {
    try {
      const hookId = await addHook.mutateAsync({ projectId, hook });
      if (hook.isSelected && hookId) {
        await selectHook.mutateAsync({ projectId, hookId });
      }
    } catch (error) {
      fail(error);
    }
  };
  const remove = async (): Promise<void> => {
    try {
      await removeHook.mutateAsync(hook.id);
      showToast('Hook removed from the project.', {
        action: { label: 'Undo', run: () => void putBack() },
      });
    } catch (error) {
      fail(error);
    }
  };

  return (
    <li
      className={`py-4 ${hook.isSelected ? '-mx-4 rounded-lg bg-amber/10 px-4' : ''}`}
    >
      {hook.isSelected ? (
        <p className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-amber">
          <Star size={14} aria-hidden="true" className="fill-amber" />
          Final hook
        </p>
      ) : null}
      <p className="break-words text-base font-medium leading-7 text-primary">
        {hook.text}
      </p>
      <p className="mt-0.5 text-xs leading-5 text-secondary">
        {[
          hook.framework,
          hook.platform,
          hook.onScreenText && `On screen: ${hook.onScreenText}`,
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
      {hook.visual ? (
        <p className="mt-1 max-w-[70ch] text-sm leading-6 text-secondary">
          First frame: {hook.visual}
        </p>
      ) : null}
      <div className="mt-2 flex flex-wrap items-center gap-x-2">
        <button
          type="button"
          aria-pressed={hook.isSelected}
          disabled={selectHook.isPending}
          onClick={() =>
            selectHook.mutate(
              { projectId, hookId: hook.isSelected ? null : hook.id },
              { onError: fail },
            )
          }
          className={`${quietButton} -ml-2`}
        >
          <Star
            size={16}
            aria-hidden="true"
            className={hook.isSelected ? 'fill-amber text-amber' : ''}
          />
          {hook.isSelected ? 'Unpick' : 'Make it the final hook'}
        </button>
        <button
          type="button"
          onClick={() => void actions.copy()}
          className={quietButton}
        >
          {actions.copied ? (
            <Check size={16} aria-hidden="true" />
          ) : (
            <Copy size={16} aria-hidden="true" />
          )}
          {actions.copied ? 'Copied' : 'Copy'}
        </button>
        <button
          type="button"
          aria-label={`Remove "${hook.text.slice(0, 40)}" from the project`}
          disabled={removeHook.isPending}
          onClick={() => void remove()}
          className={`${iconButton} ml-auto border-transparent`}
        >
          <Trash2 size={16} aria-hidden="true" />
        </button>
      </div>
      {actions.error ? (
        <p role="alert" className="text-xs text-amber">
          {actions.error}
        </p>
      ) : null}
    </li>
  );
}

/** The hooks kept for one video, the final one first. */
export function ProjectHooks({
  projectId,
  empty,
}: {
  projectId: string;
  empty: ReactNode;
}) {
  const { data, error, isPending, refetch } = useProjectHooks(projectId);

  if (isPending) return <SkeletonRows label="Loading the hooks" />;
  if (!data) {
    return (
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
    );
  }
  if (data.length === 0) return <>{empty}</>;
  return (
    <ul className="divide-y divide-white/10">
      {[...data]
        .sort((a, b) => Number(b.isSelected) - Number(a.isSelected))
        .map((hook) => (
          <HookRow key={hook.id} hook={hook} projectId={projectId} />
        ))}
    </ul>
  );
}
