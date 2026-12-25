import { useState, type ReactNode } from 'react';

import { isLate, type PlacedEntry } from '../../utils/planEntries';
import { quietButton, sectionTitle } from '../styles';
import { EntryRow } from './EntryRow';
import type { DaysViewProps } from './WeekView';

/** Shown at once; a year of posted videos would be a very long page. */
const pageSize = 30;

/** Everything in one list: what is late, what comes, what has no day yet. */
export function ListView({
  entries,
  today,
  actions,
  onEdit,
}: Omit<DaysViewProps, 'day' | 'onAdd'>) {
  const [count, setCount] = useState(pageSize);
  const isDone = (entry: PlacedEntry): boolean =>
    entry.status === 'posted' && (entry.shown.day ?? '') < today;
  const late = entries.filter((entry) => isLate(entry, today));
  const coming = entries.filter(
    (entry) => entry.shown.day !== null && entry.shown.day >= today,
  );
  const undated = entries.filter(
    (entry) => entry.shown.day === null && entry.status !== 'posted',
  );
  const done = entries.filter(isDone).reverse();

  const section = (
    title: string,
    items: readonly PlacedEntry[],
    more?: ReactNode,
  ): ReactNode =>
    items.length > 0 ? (
      <section aria-label={title}>
        <h2 className={`${sectionTitle} mb-1`}>{title}</h2>
        <ul className="divide-y divide-white/10 border-y border-white/10">
          {items.map((entry) => (
            <EntryRow
              key={entry.id}
              entry={entry}
              showDay
              actions={actions}
              onEdit={() => onEdit(entry)}
            />
          ))}
        </ul>
        {more}
      </section>
    ) : null;

  return (
    <div className="space-y-9">
      {section('Late', late)}
      {section('Coming up', coming)}
      {section('No day yet', undated)}
      {section(
        'Posted',
        done.slice(0, count),
        done.length > count ? (
          <button
            type="button"
            onClick={() => setCount((shown) => shown + pageSize)}
            className={`${quietButton} -mx-2 mt-1`}
          >
            Show older ones
          </button>
        ) : null,
      )}
    </div>
  );
}
