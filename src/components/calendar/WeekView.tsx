import { Plus } from 'lucide-react';
import { useState } from 'react';

import { useMediaQuery } from '../../hooks/useMediaQuery';
import { formatDay, fromDay } from '../../utils/dates';
import { planOfDay, type PlacedEntry } from '../../utils/planEntries';
import { weekOf } from '../../utils/timeZone';
import { plainIconButton } from '../styles';
import { EntryChip, type Dragged } from './EntryChip';
import { EntryRow } from './EntryRow';
import type { EntryActions } from './useEntryActions';

export interface DaysViewProps {
  entries: readonly PlacedEntry[];
  day: string;
  today: string;
  actions: EntryActions;
  onAdd: (day: string) => void;
  onEdit: (entry: PlacedEntry) => void;
}

const weekday = (day: string, length: 'short' | 'long'): string =>
  fromDay(day).toLocaleDateString('en-IN', { weekday: length });

/** Seven days: columns where there is room, one below the other elsewhere. */
export function WeekView(props: DaysViewProps) {
  // Narrower columns than this break most titles after every word.
  const isWide = useMediaQuery('(min-width: 1180px)');
  return isWide ? <WeekColumns {...props} /> : <WeekList {...props} />;
}

function WeekColumns({
  entries,
  day: shownDay,
  today,
  actions,
  onAdd,
  onEdit,
}: DaysViewProps) {
  const [dragged, setDragged] = useState<Dragged | null>(null);
  const [over, setOver] = useState<string | null>(null);

  return (
    <ol className="grid grid-cols-7 border-y border-white/10">
      {weekOf(shownDay).map((day) => {
        const { post, film } = planOfDay(entries, day);
        const isToday = day === today;
        return (
          <li
            key={day}
            aria-label={`${formatDay(day)}${isToday ? ', today' : ''}`}
            onDragOver={(event) => {
              if (!dragged) return;
              event.preventDefault();
              setOver(day);
            }}
            onDragLeave={() => setOver((at) => (at === day ? null : at))}
            onDrop={(event) => {
              event.preventDefault();
              setOver(null);
              const entry = entries.find(({ id }) => id === dragged?.id);
              if (entry && dragged) actions.move(entry, day, dragged.what);
              setDragged(null);
            }}
            className={`flex min-h-72 min-w-0 flex-col gap-2 border-l border-white/10 px-2 pb-3 pt-1 transition-colors first:border-l-0 ${
              over === day ? 'bg-white/5' : ''
            }`}
          >
            <div className="flex items-center justify-between">
              <p
                className={`text-sm ${isToday ? 'font-semibold text-amber' : 'text-secondary'}`}
              >
                {weekday(day, 'short')}{' '}
                <span
                  className={`font-semibold tabular-nums ${isToday ? '' : 'text-primary'}`}
                >
                  {Number(day.slice(8))}
                </span>
              </p>
              <button
                type="button"
                aria-label={`Add a video on ${formatDay(day)}`}
                onClick={() => onAdd(day)}
                className={`${plainIconButton} -mr-2`}
              >
                <Plus size={16} aria-hidden="true" />
              </button>
            </div>
            {film.map((entry) => (
              <EntryChip
                key={`film-${entry.id}`}
                entry={entry}
                what="film"
                onOpen={() => onEdit(entry)}
                onDrag={setDragged}
              />
            ))}
            {post.map((entry) => (
              <EntryChip
                key={entry.id}
                entry={entry}
                what="post"
                onOpen={() => onEdit(entry)}
                onDrag={setDragged}
              />
            ))}
          </li>
        );
      })}
    </ol>
  );
}

function WeekList({ day: shownDay, ...props }: DaysViewProps) {
  return (
    <ol className="divide-y divide-white/10 border-y border-white/10">
      {weekOf(shownDay).map((day) => (
        <li key={day}>
          <DayPlan day={day} {...props} />
        </li>
      ))}
    </ol>
  );
}

/** Everything on one day, with a way to add to it. */
export function DayPlan({
  entries,
  day,
  today,
  actions,
  onAdd,
  onEdit,
}: DaysViewProps) {
  const { post, film } = planOfDay(entries, day);
  const isToday = day === today;
  const isEmpty = post.length + film.length === 0;
  return (
    <section
      aria-label={`${formatDay(day)}${isToday ? ', today' : ''}`}
      className="grid grid-cols-[minmax(0,1fr)_2.75rem] items-start gap-x-3 py-1.5 sm:grid-cols-[7rem_minmax(0,1fr)_2.75rem]"
    >
      <p
        className={`flex min-h-11 flex-wrap content-center gap-x-1.5 text-sm font-semibold leading-5 sm:block sm:py-3 ${isToday ? 'text-amber' : 'text-primary'}`}
      >
        {isToday ? <span className="sm:block">Today</span> : null}
        {isToday ? <span className="sr-only">, </span> : null}
        <span>{formatDay(day)}</span>
      </p>
      <button
        type="button"
        aria-label={`Add a video on ${formatDay(day)}`}
        onClick={() => onAdd(day)}
        className={`${plainIconButton} sm:col-start-3`}
      >
        <Plus size={18} aria-hidden="true" />
      </button>
      {isEmpty ? (
        <p className="hidden min-h-11 items-center text-sm text-secondary sm:col-start-2 sm:row-start-1 sm:flex">
          Nothing planned
        </p>
      ) : (
        <ul className="col-span-2 divide-y divide-white/10 sm:col-span-1 sm:col-start-2 sm:row-start-1">
          {film.map((entry) => (
            <EntryRow
              key={`film-${entry.id}`}
              entry={entry}
              isFilming
              actions={actions}
              onEdit={() => onEdit(entry)}
            />
          ))}
          {post.map((entry) => (
            <EntryRow
              key={entry.id}
              entry={entry}
              actions={actions}
              onEdit={() => onEdit(entry)}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
