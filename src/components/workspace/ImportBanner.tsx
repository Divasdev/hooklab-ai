import { useState } from 'react';

import { usePreferences } from '../../hooks/useAccountData';
import { useGuestImport } from '../../hooks/useGuestImport';
import { useLocalStore } from '../../hooks/useLocalStore';
import { describeGuestWork, importChoiceStore } from '../../utils/guestImport';
import { primaryButton, quietButton } from '../styles';
import { ImportStatus } from './ImportStatus';

const laterDays = 3;

/**
 * Offers to copy what was made in this browser before signing in. Nothing is
 * copied until someone says so, and the rest of the page works meanwhile.
 */
export function ImportBanner() {
  const { work, waiting, progress, result, run } = useGuestImport();
  const keepsResults = usePreferences().data?.saveResults === true;
  const choice = useLocalStore(importChoiceStore);
  const [closed, setClosed] = useState(false);

  const answered = choice.separate || choice.laterUntil > Date.now();
  if (closed || (!progress && !result && (waiting === 0 || answered))) {
    return null;
  }

  return (
    <section
      aria-label="Work from before you signed in"
      className="mb-7 rounded-lg bg-surface-elevated px-4 py-4 sm:px-5"
    >
      {progress || result ? (
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <ImportStatus progress={progress} result={result} />
          {result ? (
            <div className="flex gap-2">
              {result.failed > 0 && waiting > 0 ? (
                <button type="button" onClick={run} className={quietButton}>
                  Try again
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => {
                  setClosed(true);
                  importChoiceStore.set((current) => ({
                    ...current,
                    laterUntil: Date.now() + laterDays * 86_400_000,
                  }));
                }}
                className={quietButton}
              >
                Close
              </button>
            </div>
          ) : null}
        </div>
      ) : (
        <>
          <h2 className="text-base font-semibold text-primary">
            Bring what you already made into your workspace?
          </h2>
          <p className="mt-1 max-w-[65ch] text-sm leading-6 text-secondary">
            This browser has {describeGuestWork(work)} from before you signed
            in. Importing copies them to your account. The originals stay here.
            {work.results.length > 0 && !keepsResults
              ? ' Results of posted videos stay in this browser until you say they may go to your account.'
              : ''}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
            <button type="button" onClick={run} className={primaryButton}>
              Import existing data
            </button>
            <button
              type="button"
              onClick={() =>
                importChoiceStore.set({ separate: true, laterUntil: 0 })
              }
              className={quietButton}
            >
              Keep separate
            </button>
            <button
              type="button"
              onClick={() =>
                importChoiceStore.set({
                  separate: false,
                  laterUntil: Date.now() + laterDays * 86_400_000,
                })
              }
              className={quietButton}
            >
              Remind me later
            </button>
          </div>
        </>
      )}
    </section>
  );
}
