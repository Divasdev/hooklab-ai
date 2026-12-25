import { Clapperboard } from 'lucide-react';
import { Link } from 'react-router-dom';

import { scriptsPath } from '../../config/routes';
import { useAccountId } from '../../hooks/useAccountData';
import { usePageMeta } from '../../hooks/usePageMeta';
import {
  unsavedProductionsStore,
  useProduction,
} from '../../hooks/useProduction';
import { cloudMessage } from '../../services/cloud';
import type { ScriptSession, SessionState } from '../../utils/scriptSession';
import { countOpen } from '../../utils/scripts';
import { Notice } from '../Notice';
import { SaveProblem } from '../scripts/SaveProblem';
import { ScriptSteps } from '../scripts/ScriptSteps';
import { primaryButton, secondaryButton } from '../styles';
import { SkeletonRows } from '../ui/Skeleton';
import { FilmDesk } from './FilmDesk';

/** Planning and filming one script. Its words are changed in the editor. */
export default function FilmWorkspace({
  session,
  state,
  active,
  onKeepAsNew,
}: {
  session: ScriptSession;
  state: SessionState;
  active: boolean;
  onKeepAsNew: () => void;
}) {
  const { script } = state;
  const hasAccount = useAccountId() !== '';
  const { data, error, isFetching, refetch } = useProduction(script.id);
  usePageMeta(active ? `Filming ${script.title} – HookLab.AI` : null, '/app');
  const scriptPath = scriptsPath(hasAccount, script.id);
  const isDraft = script.status === 'draft';
  const isUntouched =
    data?.revision === 0 &&
    !unsavedProductionsStore.get().some(({ id }) => id === script.id);
  const open = countOpen(script.scenes);

  return (
    <div>
      <ScriptSteps scriptId={script.id} step="film" />
      <h1 className="break-words font-display text-2xl font-semibold leading-tight tracking-[-0.01em] text-primary sm:text-[1.75rem]">
        {script.title}
      </h1>
      <SaveProblem
        state={state}
        onRetry={() => void session.flush()}
        onResolve={(keep) => void session.resolve(keep)}
        onKeepAsNew={onKeepAsNew}
      />
      {script.scenes.length === 0 ? (
        <div className="mt-4">
          <p className="max-w-[60ch] text-base leading-7 text-secondary">
            This script has no scenes yet, so there is nothing to film.
          </p>
          <Link to={scriptPath} className={`${secondaryButton} mt-4`}>
            Add scenes
          </Link>
        </div>
      ) : !data ? (
        error ? (
          <div className="mt-5">
            <Notice
              action={
                <button
                  type="button"
                  disabled={isFetching}
                  onClick={() => void refetch()}
                  className={secondaryButton}
                >
                  {isFetching ? 'Trying…' : 'Try again'}
                </button>
              }
            >
              {cloudMessage(error)}
            </Notice>
          </div>
        ) : (
          <div className="mt-6">
            <SkeletonRows label="Loading the filming notes" />
          </div>
        )
      ) : isDraft && isUntouched ? (
        <div className="mt-4 max-w-[60ch]">
          <p className="text-base leading-7 text-secondary">
            This script is still a draft. Once the words are settled, plan each
            shot, read from the teleprompter and keep track of your takes here.
          </p>
          {open > 0 ? (
            <p className="mt-3 text-sm leading-6 text-amber">
              {open === 1
                ? '1 scene still needs a detail from you.'
                : `${open} scenes still need a detail from you.`}
            </p>
          ) : null}
          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() =>
                session.change((current) => ({
                  ...current,
                  status: 'approved',
                }))
              }
              className={primaryButton}
            >
              <Clapperboard size={16} aria-hidden="true" />
              It's ready to film
            </button>
            <Link to={scriptPath} className={secondaryButton}>
              Keep writing
            </Link>
          </div>
        </div>
      ) : (
        <>
          {isDraft ? (
            <p className="mt-2 max-w-[65ch] text-sm leading-6 text-secondary">
              The script is a draft again. Your notes stay with their scenes
              while you change it.
            </p>
          ) : null}
          <FilmDesk
            script={script}
            stored={data}
            active={active}
            scriptPath={scriptPath}
          />
        </>
      )}
    </div>
  );
}
