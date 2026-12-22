import { Trash2 } from 'lucide-react';

import { useHistory } from '../hooks/useHistory';
import type { Mode } from '../types/hooks';
import type { OpenCreate } from '../utils/handoff';
import { ConfirmButton } from './ConfirmButton';
import { EmptyState } from './EmptyState';
import { iconButton } from './styles';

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
  const { entries, deleteEntry, clearEntries } = useHistory();

  if (entries.length === 0) {
    return (
      <EmptyState
        title="Nothing here yet"
        action={{ to: '/app/create', label: 'Write hooks' }}
      >
        Your last 20 cuts, roasts and comparisons are kept here, so you can open
        them again without using a new cut.
      </EmptyState>
    );
  }

  return (
    <div>
      <ul className="divide-y divide-white/10 border-y border-white/10">
        {entries.map((entry) => (
          <li key={entry.id} className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onCreate({ kind: 'restore', entry })}
              className="group min-h-16 min-w-0 flex-1 py-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-amber"
            >
              <span className="block truncate text-base text-primary transition-colors group-hover:text-cyan">
                {entry.script}
              </span>
              <span className="mt-0.5 block text-xs text-secondary">
                {modeNames[entry.mode]} · {entry.platform} ·{' '}
                {formatTime(entry.timestamp)}
              </span>
            </button>
            <button
              type="button"
              onClick={() => deleteEntry(entry.id)}
              aria-label={`Delete "${entry.script.slice(0, 40)}" from history`}
              className={iconButton}
            >
              <Trash2 size={16} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-5">
        <ConfirmButton
          label="Clear history"
          question="This removes all of these. Saved hooks stay."
          confirmLabel="Clear history"
          onConfirm={clearEntries}
        />
      </div>
    </div>
  );
}
