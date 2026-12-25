import { lazy, Suspense } from 'react';

import { useScriptActions, useScriptSession } from '../../hooks/useScripts';
import { cloudMessage } from '../../services/cloud';
import type { Script } from '../../types/scripts';
import { createId } from '../../utils/localStore';
import { contentOf } from '../../utils/scripts';
import { showToast } from '../../utils/toast';
import { SkeletonRows } from '../ui/Skeleton';
import { ScriptEditor } from './ScriptEditor';
import type { ScriptStep } from './ScriptSteps';

const FilmWorkspace = lazy(() => import('../film/FilmWorkspace'));
const PostWorkspace = lazy(() => import('../posts/PostWorkspace'));

/**
 * One open script, being written, filmed or posted. All work on the same
 * unsaved text, so switching between them can't lose or repeat a change.
 */
export function ScriptDesk({
  stored,
  step,
  active,
  onOpen,
  onDeleted,
}: {
  stored: Script;
  step: ScriptStep;
  /** False while another page is showing: dialogs stay closed then. */
  active: boolean;
  onOpen: (id: string) => void;
  onDeleted: () => void;
}) {
  const { session, state } = useScriptSession(stored);
  const { create } = useScriptActions();

  const keepAsNew = (): void =>
    create.mutate(
      {
        ...contentOf(session.getState().script),
        clientId: createId(),
        projectId: null,
      },
      {
        onSuccess: ({ id }) => onOpen(id),
        onError: (error) => showToast(cloudMessage(error), { tone: 'problem' }),
      },
    );

  if (step !== 'write') {
    const Workspace = step === 'film' ? FilmWorkspace : PostWorkspace;
    return (
      <Suspense fallback={<SkeletonRows label="Loading" />}>
        <Workspace
          session={session}
          state={state}
          active={active}
          onKeepAsNew={keepAsNew}
        />
      </Suspense>
    );
  }
  return (
    <ScriptEditor
      session={session}
      state={state}
      active={active}
      onKeepAsNew={keepAsNew}
      onDeleted={onDeleted}
    />
  );
}
