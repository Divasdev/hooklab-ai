import { useState } from 'react';

import type { SessionState } from '../../utils/scriptSession';
import { describeTime } from '../../utils/projects';
import { toPlainText } from '../../utils/scripts';
import { Notice } from '../Notice';
import { primaryButton, quietButton, secondaryButton } from '../styles';

interface SaveProblemProps {
  state: SessionState;
  onRetry: () => void;
  onResolve: (keep: 'mine' | 'theirs') => void;
  onKeepAsNew: () => void;
}

/** Whatever stands between the text on screen and it being saved. */
export function SaveProblem({
  state,
  onRetry,
  onResolve,
  onKeepAsNew,
}: SaveProblemProps) {
  const [reading, setReading] = useState(false);
  const { status, problem, theirs, gone } = state;

  if (status === 'conflict' && theirs) {
    return (
      <section
        role="alert"
        className="mt-5 rounded-lg border border-amber/40 bg-amber/10 p-4"
      >
        <h2 className="text-base font-semibold text-primary">
          This script was also changed somewhere else
        </h2>
        <p className="mt-1 max-w-[65ch] text-sm leading-6 text-secondary">
          Another tab or device saved “{theirs.title}”{' '}
          {describeTime(theirs.updatedAt)}. Choose which text to go on with. The
          other one is kept under Earlier versions.
        </p>
        {reading ? (
          <pre
            tabIndex={0}
            aria-label="The other text"
            className="mt-3 max-h-64 overflow-y-auto whitespace-pre-wrap break-words rounded-md bg-bg/60 p-3 font-body text-sm leading-6 text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber"
          >
            {toPlainText(theirs)}
          </pre>
        ) : null}
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onResolve('mine')}
            className={primaryButton}
          >
            Keep what is on this screen
          </button>
          <button
            type="button"
            onClick={() => onResolve('theirs')}
            className={secondaryButton}
          >
            Use the other text
          </button>
          <button
            type="button"
            aria-expanded={reading}
            onClick={() => setReading((current) => !current)}
            className={quietButton}
          >
            {reading ? 'Hide the other text' : 'Read the other text'}
          </button>
        </div>
        {problem ? (
          <p className="mt-2 text-sm leading-6 text-amber">{problem}</p>
        ) : null}
      </section>
    );
  }
  if (!problem) return null;
  return (
    <div className="mt-5">
      <Notice
        action={
          gone ? (
            <button
              type="button"
              onClick={onKeepAsNew}
              className={secondaryButton}
            >
              Keep it as a new script
            </button>
          ) : status === 'failed' ? (
            <button type="button" onClick={onRetry} className={secondaryButton}>
              Try again
            </button>
          ) : null
        }
      >
        {gone
          ? 'This script was deleted somewhere else. Your text is still here.'
          : problem}
        {status === 'failed' && !gone && !state.atRisk
          ? ' Your changes are kept in this browser meanwhile.'
          : ''}
        {state.atRisk ? ' Copy the text before you close this page.' : ''}
      </Notice>
    </div>
  );
}
