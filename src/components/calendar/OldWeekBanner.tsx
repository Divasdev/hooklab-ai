import { useState } from 'react';

import type { Calendar } from '../../hooks/useCalendar';
import { useLocalStore } from '../../hooks/useLocalStore';
import { getWorkspaceId } from '../../lib/accountScope';
import { cloudMessage } from '../../services/cloud';
import {
  findOldWeek,
  settledWeekStore,
  settleOldWeek,
} from '../../utils/guestCalendar';
import { weekStore } from '../../utils/workspace';
import { primaryButton, quietButton } from '../styles';

/**
 * A week an account planned before the calendar is only in this browser. It is
 * offered once, because putting it in the account is the creator's decision.
 */
export function OldWeekBanner({ calendar }: { calendar: Calendar }) {
  useLocalStore(weekStore);
  useLocalStore(settledWeekStore);
  const [adding, setAdding] = useState(false);
  const [problem, setProblem] = useState('');
  const videos = findOldWeek();
  if (videos.length === 0) return null;

  const add = async (): Promise<void> => {
    const owner = getWorkspaceId();
    setAdding(true);
    setProblem('');
    try {
      await calendar.apply(videos, []);
      if (getWorkspaceId() === owner) settleOldWeek(videos);
    } catch (caught) {
      // Adding again adds nothing twice.
      setProblem(cloudMessage(caught));
    } finally {
      setAdding(false);
    }
  };

  return (
    <section
      aria-label="A week you planned earlier"
      className="mt-6 rounded-lg bg-surface-elevated px-4 py-4 sm:px-5"
    >
      <h2 className="text-base font-semibold text-primary">
        Put the week you planned earlier in this calendar?
      </h2>
      <p className="mt-1 max-w-[65ch] text-sm leading-6 text-secondary">
        {videos.length === 1
          ? '1 video is only in this browser.'
          : `${videos.length} videos are only in this browser.`}{' '}
        Adding them saves them to your account, so you see them on every device.
      </p>
      {problem ? (
        <p role="alert" className="mt-2 text-sm leading-6 text-amber">
          {problem}
        </p>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-3">
        <button
          type="button"
          disabled={adding}
          onClick={() => void add()}
          className={primaryButton}
        >
          {adding ? 'Adding…' : 'Add them'}
        </button>
        <button
          type="button"
          disabled={adding}
          onClick={() => settleOldWeek(videos)}
          className={quietButton}
        >
          No, leave them
        </button>
      </div>
    </section>
  );
}
