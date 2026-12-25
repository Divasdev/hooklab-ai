import { useState } from 'react';

import { useResultsPlace } from '../../hooks/useResults';
import { cloudMessage } from '../../services/cloud';
import { plural } from '../../utils/results';
import { showToast } from '../../utils/toast';
import { primaryButton, quietButton, secondaryButton } from '../styles';

/** Runs one of the moves, says when it fails, and blocks a second press. */
const useMove = () => {
  const [busy, setBusy] = useState(false);
  const run = async (
    work: () => Promise<void>,
    done: string,
  ): Promise<void> => {
    setBusy(true);
    try {
      await work();
      showToast(done);
    } catch (error) {
      showToast(cloudMessage(error), { tone: 'problem' });
    } finally {
      setBusy(false);
    }
  };
  return { busy, run };
};

const moved = 'Your results are in your account now.';
const kept = 'Your results stay in this browser.';

/** Asks once whether results may go to the account, and about stragglers. */
export function KeepInAccount() {
  const place = useResultsPlace();
  const { busy, run } = useMove();
  const { browserOnly, isOpen } = place;
  if (!isOpen && browserOnly.length === 0) return null;
  return (
    <section
      aria-label="Where your results are kept"
      className="mb-7 rounded-lg bg-surface-elevated px-4 py-4 sm:px-5"
    >
      <h2 className="text-base font-semibold text-primary">
        {isOpen
          ? 'Keep your results in your account?'
          : `${plural(browserOnly.length, 'video is', 'videos are')} only in this browser`}
      </h2>
      <p className="mt-1 max-w-[65ch] text-sm leading-6 text-secondary">
        {isOpen
          ? 'They are only in this browser now. In your account you see them on every device: titles, first lines, addresses and numbers. You can change this at any time in Settings.'
          : 'They were not in your account when you chose to keep your results there.'}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => void run(place.moveToAccount, moved)}
          className={primaryButton}
        >
          {busy ? 'Saving…' : isOpen ? 'Keep them in my account' : 'Add them'}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            if (isOpen) void run(place.stayInBrowser, kept);
            else place.leaveBrowserOnly();
          }}
          className={quietButton}
        >
          {isOpen ? 'Only in this browser' : 'Leave them here'}
        </button>
      </div>
    </section>
  );
}

/** The same choice in Settings, where it can be changed. */
export function ResultsPlaceSetting() {
  const place = useResultsPlace();
  const { busy, run } = useMove();
  if (place.inAccount === null) return null;
  return (
    <div className="mt-3">
      <p className="max-w-[65ch] text-sm leading-6 text-secondary">
        {place.inAccount
          ? 'Your posted videos and their numbers are in your account, on every device. Moving them back copies them to this browser and deletes them from your account.'
          : 'Your posted videos and their numbers are only in this browser.'}
      </p>
      <button
        type="button"
        disabled={busy}
        onClick={() =>
          void (place.inAccount
            ? run(place.moveToBrowser, kept)
            : run(place.moveToAccount, moved))
        }
        className={`${secondaryButton} mt-3`}
      >
        {busy
          ? 'Moving…'
          : place.inAccount
            ? 'Move them back to this browser'
            : 'Keep them in my account'}
      </button>
    </div>
  );
}
