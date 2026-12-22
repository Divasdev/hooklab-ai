import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import { useAccountId, usePreferences } from '../hooks/useAccountData';
import { useHistory } from '../hooks/useHistory';
import { cloudMessage } from '../services/cloud';
import type { Mode } from '../types/hooks';
import type { OpenCreate } from '../utils/handoff';
import { showToast } from '../utils/toast';
import { ConfirmButton } from './ConfirmButton';
import { EmptyState } from './EmptyState';
import { Notice } from './Notice';
import { iconButton, secondaryButton, textLink } from './styles';
import { SkeletonRows } from './ui/Skeleton';

const modeNames: Record<Mode, string> = {
  generate: '10 hooks',
  roast: 'Roast',
  compare: 'Comparison',
};

const formatTime = (timestamp: number): string =>
  new Date(timestamp).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });

export function HistoryPanel({ onCreate }: { onCreate: OpenCreate }) {
  const history = useHistory();
  const { entries, total, error, loadMore } = history;
  const inAccount = useAccountId() !== '';
  const isOff = usePreferences().data?.saveHistory === false;
  const [opening, setOpening] = useState('');

  const open = (id: string): void => {
    if (opening) return;
    setOpening(id);
    history
      .openEntry(id)
      .then((entry) => onCreate({ kind: 'restore', entry }))
      .catch((caught: unknown) =>
        showToast(cloudMessage(caught), { tone: 'problem' }),
      )
      .finally(() => setOpening(''));
  };

  const offNote = isOff ? (
    <p className="mb-4 text-sm leading-6 text-secondary">
      New runs aren't being saved, because history is switched off in{' '}
      <Link to="/settings#data" className={textLink}>
        Settings
      </Link>
      .
    </p>
  ) : null;

  if (history.loading) return <SkeletonRows label="Loading your history" />;
  if (entries.length === 0) {
    if (error) return <Notice>{error}</Notice>;
    return (
      <>
        {offNote}
        <EmptyState
          title="Nothing here yet"
          action={{ to: '/app/create', label: 'Write hooks' }}
        >
          Your last {inAccount ? '500' : '20'} cuts, roasts and comparisons are
          kept {inAccount ? 'in your account' : 'here'}, so you can open them
          again without using a new cut.
        </EmptyState>
      </>
    );
  }

  return (
    <div>
      {offNote}
      <ul className="divide-y divide-white/10 border-y border-white/10">
        {entries.map((entry) => (
          <li key={entry.id} className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => open(entry.id)}
              aria-busy={opening === entry.id}
              className="group min-h-16 min-w-0 flex-1 py-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-amber"
            >
              <span className="block truncate text-base text-primary transition-colors group-hover:text-cyan">
                {entry.script}
              </span>
              <span className="mt-0.5 block text-xs text-secondary">
                {modeNames[entry.mode]} · {entry.platform} ·{' '}
                {formatTime(entry.timestamp)}
                {opening === entry.id ? ' · Opening…' : ''}
              </span>
            </button>
            <button
              type="button"
              onClick={() => history.deleteEntry(entry.id)}
              aria-label={`Delete "${entry.script.slice(0, 40)}" from history`}
              className={iconButton}
            >
              <Trash2 size={16} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        {loadMore ? (
          <button type="button" onClick={loadMore} className={secondaryButton}>
            Show more
          </button>
        ) : null}
        <ConfirmButton
          label="Clear history"
          question={
            total > entries.length
              ? `This removes all ${total}, also the ones not shown. Saved hooks stay.`
              : 'This removes all of these. Saved hooks stay.'
          }
          confirmLabel="Clear history"
          onConfirm={history.clearEntries}
        />
      </div>
    </div>
  );
}
