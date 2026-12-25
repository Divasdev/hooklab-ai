import { LoaderCircle, WandSparkles } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';

import { sceneEditLabels } from '../../data/scripts';
import {
  sceneEdits,
  scriptLimits,
  type Scene,
  type SceneDraft,
  type SceneEdit,
} from '../../types/scripts';
import { sceneFromDraft, sceneSeconds } from '../../utils/scripts';
import { Notice } from '../Notice';
import { NumberWarning } from '../NumberWarning';
import { field, primaryButton, quietButton, secondaryButton } from '../styles';

/** What the AI was asked for one scene, and what came back. */
export type SceneProposal =
  | { state: 'asking' }
  | { state: 'failed'; message: string }
  /** `askedOn` is the scene as it was sent, to notice later edits. */
  | { state: 'ready'; draft: SceneDraft; askedOn: Scene };

interface SceneChangeProps {
  scene: Scene;
  number: number;
  /** The chosen opening line, when this scene has to start with it. */
  hook: string;
  proposal: SceneProposal | undefined;
  /** Null while it isn't known. */
  left: number | null;
  onAsk: (edit: SceneEdit, instruction?: string) => void;
  onAccept: () => void;
  onDiscard: () => void;
}

const quickEdits = sceneEdits.filter(
  (edit): edit is Exclude<SceneEdit, 'custom'> => edit !== 'custom',
);

/** Asks the AI to change one scene and shows the result before it is used. */
export function SceneChange({
  scene,
  number,
  hook,
  proposal,
  left,
  onAsk,
  onAccept,
  onDiscard,
}: SceneChangeProps) {
  const [instruction, setInstruction] = useState('');
  const inputId = useId();
  const isAsking = proposal?.state === 'asking';
  const isEmpty = !scene.spoken.trim() && !scene.onScreen && !scene.visual;

  if (proposal?.state === 'ready') {
    const { draft, askedOn } = proposal;
    const next = sceneFromDraft(draft, scene.id);
    const wasEdited =
      askedOn.spoken !== scene.spoken ||
      askedOn.onScreen !== scene.onScreen ||
      askedOn.visual !== scene.visual;
    const losesHook =
      Boolean(hook) &&
      scene.spoken.includes(hook) &&
      !draft.spoken.includes(hook);
    return (
      <div
        role="group"
        aria-label={`New version of scene ${number}`}
        className="mt-4 rounded-lg bg-surface-elevated p-4"
      >
        <p className="text-sm font-semibold text-primary">
          New version, about {sceneSeconds(next)} s instead of{' '}
          {sceneSeconds(scene)} s
        </p>
        <p className="mt-2 whitespace-pre-wrap break-words text-base leading-7 text-primary">
          {draft.spoken || 'Nothing is said in this scene.'}
        </p>
        <dl className="mt-2 space-y-1 text-sm leading-6 text-secondary">
          {draft.on_screen_text ? (
            <div>
              <dt className="inline">On screen: </dt>
              <dd className="inline text-primary">{draft.on_screen_text}</dd>
            </div>
          ) : null}
          {draft.visual ? (
            <div>
              <dt className="inline">Shot: </dt>
              <dd className="inline text-primary">{draft.visual}</dd>
            </div>
          ) : null}
          {draft.fill_in ? (
            <div>
              <dt className="inline">You add: </dt>
              <dd className="inline text-amber">{draft.fill_in}</dd>
            </div>
          ) : null}
        </dl>
        <NumberWarning numbers={draft.check_numbers} />
        {losesHook ? (
          <p className="mt-2 text-sm leading-6 text-amber">
            This no longer has your chosen opening line.
          </p>
        ) : null}
        {wasEdited ? (
          <p className="mt-2 text-sm leading-6 text-amber">
            You changed this scene after asking. Using this replaces those
            changes too.
          </p>
        ) : null}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button type="button" onClick={onAccept} className={primaryButton}>
            Use this version
          </button>
          <button type="button" onClick={onDiscard} className={secondaryButton}>
            Keep mine
          </button>
          <p className="text-xs leading-5 text-secondary">
            Your current text is kept under Earlier versions.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-4 rounded-lg bg-surface-elevated p-4">
      <div className="flex flex-wrap gap-2">
        {quickEdits.map((edit) => (
          <button
            key={edit}
            type="button"
            disabled={isAsking || isEmpty || left === 0}
            onClick={() => onAsk(edit)}
            className="min-h-11 rounded-full border border-white/15 px-3.5 text-sm text-primary transition hover:border-cyan/60 hover:text-cyan focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber disabled:cursor-not-allowed disabled:opacity-50"
          >
            {sceneEditLabels[edit]}
          </button>
        ))}
      </div>
      <form
        className="mt-3"
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          if (instruction.trim().length >= 3 && !isAsking && left !== 0) {
            onAsk('custom', instruction.trim());
          }
        }}
      >
        <label
          htmlFor={inputId}
          className="mb-2 block text-sm font-medium text-secondary"
        >
          Or say what should change
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id={inputId}
            type="text"
            value={instruction}
            maxLength={scriptLimits.instruction}
            disabled={isAsking}
            placeholder="Start with the missed bus"
            onChange={(event) => setInstruction(event.target.value)}
            className={field}
          />
          <button
            type="submit"
            disabled={isAsking || instruction.trim().length < 3 || left === 0}
            className={`${secondaryButton} shrink-0`}
          >
            <WandSparkles size={16} aria-hidden="true" />
            Change it
          </button>
        </div>
      </form>
      <div aria-live="polite">
        {isAsking ? (
          <p className="mt-3 flex items-center gap-2 text-sm text-secondary">
            <LoaderCircle
              size={16}
              aria-hidden="true"
              className="animate-spin"
            />
            Writing a new version of this scene…
          </p>
        ) : proposal?.state === 'failed' ? (
          <div className="mt-3">
            <Notice
              action={
                <button
                  type="button"
                  onClick={onDiscard}
                  className={quietButton}
                >
                  Dismiss
                </button>
              }
            >
              {proposal.message}
            </Notice>
          </div>
        ) : (
          <p className="mt-3 text-xs leading-5 text-secondary">
            {left === 0
              ? "You've used today's rewrites. You can still edit the scene yourself."
              : `Only this scene changes, and you see it first.${left === null ? '' : ` ${left} ${left === 1 ? 'rewrite' : 'rewrites'} left today.`}`}
          </p>
        )}
      </div>
    </div>
  );
}
