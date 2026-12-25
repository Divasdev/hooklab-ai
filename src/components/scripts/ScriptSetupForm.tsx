import { LoaderCircle, PencilLine, WandSparkles } from 'lucide-react';
import type { FormEvent } from 'react';

import { useAccount } from '../../hooks/useAccount';
import { useAccountId } from '../../hooks/useAccountData';
import { useProject, useProjectHooks } from '../../hooks/useProjects';
import type { Project } from '../../types/projects';
import { formatResetIn, remaining } from '../../utils/account';
import { unconfirmed, type ScriptSetup } from '../../utils/scriptSetup';
import { Notice } from '../Notice';
import { NumberWarning } from '../NumberWarning';
import { ActiveProject } from '../projects/ActiveProject';
import { primaryButton, secondaryButton, textLink } from '../styles';
import { BriefFields } from './BriefFields';

interface ScriptSetupFormProps {
  setup: ScriptSetup;
  writing: boolean;
  error: string | null;
  onChange: (change: (setup: ScriptSetup) => ScriptSetup) => void;
  onWrite: () => void;
  onManual: () => void;
}

/** What a new script is about. The AI is one of two ways to go on from here. */
export function ScriptSetupForm({
  setup,
  writing,
  error,
  onChange,
  onWrite,
  onManual,
}: ScriptSetupFormProps) {
  const hasAccount = useAccountId() !== '';
  const { status } = useAccount();
  const left = remaining(status, 'expand');
  const { brief, project } = setup;
  const { data: current } = useProject(project?.id);
  const { data: hooks } = useProjectHooks(project?.id);
  const final = hooks?.find(({ isSelected }) => isSelected)?.text;
  const isReady =
    brief.idea.trim().length >= 10 || brief.hook.trim().length >= 10;

  // A project brings its own idea, but never replaces what was typed.
  const choose = (next: Project | null): void =>
    onChange((before) => ({
      ...before,
      project: next ? { id: next.id, title: next.title } : null,
      touched: true,
      ...(next && !before.brief.idea.trim()
        ? {
            platform: next.platform,
            brief: {
              ...before.brief,
              idea: next.originalIdea || next.title,
              format: next.contentType,
            },
          }
        : {}),
    }));

  return (
    <form
      className="mt-6 max-w-3xl"
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        if (isReady && !writing && left !== 0) onWrite();
      }}
    >
      {hasAccount ? (
        <div className="mb-6 text-sm leading-6 text-secondary">
          <ActiveProject
            projectId={project?.id ?? null}
            title={current?.title ?? project?.title}
            newProject={{ originalIdea: brief.idea, platform: setup.platform }}
            question="Which project is this script for?"
            onChange={choose}
          />
        </div>
      ) : null}
      <BriefFields
        value={setup}
        disabled={writing}
        onChange={({ brief: change, ...rest }) =>
          onChange((before) => ({
            ...before,
            ...rest,
            brief: { ...before.brief, ...change },
            touched: true,
          }))
        }
        ideaNote={
          <>
            <NumberWarning numbers={unconfirmed(setup)} />
            {setup.fillIn ? (
              <p className="mt-2 flex gap-2 text-sm leading-6 text-amber">
                <PencilLine
                  size={15}
                  aria-hidden="true"
                  className="mt-1 shrink-0"
                />
                <span>
                  <span className="font-semibold">Only you know:</span>{' '}
                  {setup.fillIn} Add it to the real details below.
                </span>
              </p>
            ) : null}
          </>
        }
        hookNote={
          final && final !== brief.hook ? (
            <p className="mt-2 text-sm leading-6 text-secondary">
              The project's final hook is “{final}”.{' '}
              <button
                type="button"
                onClick={() =>
                  onChange((before) => ({
                    ...before,
                    brief: { ...before.brief, hook: final },
                    touched: true,
                  }))
                }
                className={`${textLink} -my-3 inline-flex min-h-11 items-center`}
              >
                Open with it
              </button>
            </p>
          ) : null
        }
      />

      {error ? (
        <div className="mt-6">
          <Notice>{error}</Notice>
        </div>
      ) : null}
      <div className="mt-7 flex flex-wrap gap-3">
        <button
          type="submit"
          disabled={!isReady || writing || left === 0}
          className={primaryButton}
        >
          {writing ? (
            <LoaderCircle
              size={17}
              aria-hidden="true"
              className="animate-spin"
            />
          ) : (
            <WandSparkles size={17} aria-hidden="true" />
          )}
          {writing ? 'Writing the script…' : 'Write the script'}
        </button>
        <button
          type="button"
          disabled={writing}
          onClick={onManual}
          className={secondaryButton}
        >
          <PencilLine size={17} aria-hidden="true" />
          Write it myself
        </button>
      </div>
      <p role="status" className="mt-3 text-sm leading-6 text-secondary">
        {writing
          ? 'This takes up to half a minute. You can look around meanwhile.'
          : left === 0 && status
            ? `No scripts or outlines left today. New ones come in ${formatResetIn(status.resetAt)}. Writing it yourself always works.`
            : left === null
              ? 'Every scene stays yours to change afterwards.'
              : `${left} ${left === 1 ? 'script or outline' : 'scripts or outlines'} left today. Every scene stays yours to change afterwards.`}
      </p>
    </form>
  );
}
