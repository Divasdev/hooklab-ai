import { useState } from 'react';

import { useMediaQuery } from '../../hooks/useMediaQuery';
import { formatDay } from '../../utils/dates';
import { planOfDay } from '../../utils/planEntries';
import { monthOf } from '../../utils/timeZone';
import { EntryChip, type Dragged } from './EntryChip';
import { DayPlan, type DaysViewProps } from './WeekView';

const weekdays = [
  ['Mon', 'Monday'],
  ['Tue', 'Tuesday'],
  ['Wed', 'Wednesday'],
  ['Thu', 'Thursday'],
  ['Fri', 'Friday'],
  ['Sat', 'Saturday'],
  ['Sun', 'Sunday'],
] as const;

const chipsPerDay = 3;

/** "3 videos, 1 to film" */
const countOf = (post: number, film: number): string =>
  [
    post > 0 ? `${post} ${post === 1 ? 'video' : 'videos'}` : '',
    film > 0 ? `${film} to film` : '',
  ]
    .filter(Boolean)
    .join(', ') || 'nothing planned';

/** A month, and below it the day that is picked in it. */
export function MonthView({
  onPick,
  ...props
}: DaysViewProps & { onPick: (day: string) => void }) {
  const { entries, day: picked, today, actions, onEdit } = props;
  const hasRoom = useMediaQuery('(min-width: 900px)');
  const [dragged, setDragged] = useState<Dragged | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const days = monthOf(picked);
  const weeks = Array.from({ length: days.length / 7 }, (_, index) =>
    days.slice(index * 7, index * 7 + 7),
  );

  return (
    <>
      <table className="w-full table-fixed border-collapse">
        <thead>
          <tr>
            {weekdays.map(([short, long]) => (
              <th
                key={short}
                scope="col"
                className="pb-2 text-xs font-medium text-secondary"
              >
                <abbr title={long} className="no-underline">
                  {short}
                </abbr>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={week[0]}>
              {week.map((day) => {
                const { post, film } = planOfDay(entries, day);
                const isOther = day.slice(0, 7) !== picked.slice(0, 7);
                const isPicked = day === picked;
                const chips = [
                  ...film.map((entry) => ({ entry, what: 'film' as const })),
                  ...post.map((entry) => ({ entry, what: 'post' as const })),
                ];
                return (
                  <td
                    key={day}
                    onDragOver={(event) => {
                      if (!dragged) return;
                      event.preventDefault();
                      setOver(day);
                    }}
                    onDragLeave={() =>
                      setOver((at) => (at === day ? null : at))
                    }
                    onDrop={(event) => {
                      event.preventDefault();
                      setOver(null);
                      const entry = entries.find(
                        ({ id }) => id === dragged?.id,
                      );
                      if (entry && dragged) {
                        actions.move(entry, day, dragged.what);
                      }
                      setDragged(null);
                    }}
                    className={`border border-white/10 align-top transition-colors ${hasRoom ? 'h-28 p-1' : 'p-0'} ${
                      over === day ? 'bg-white/5' : ''
                    }`}
                  >
                    <button
                      type="button"
                      aria-pressed={isPicked}
                      aria-label={`${formatDay(day)}${day === today ? ', today' : ''}: ${countOf(post.length, film.length)}`}
                      onClick={() => onPick(day)}
                      className={`flex w-full rounded-md text-sm tabular-nums transition-colors hover:text-cyan focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-amber ${
                        hasRoom
                          ? 'min-h-7 items-center px-1.5'
                          : 'min-h-14 flex-col items-center justify-center gap-1'
                      } ${isPicked ? 'bg-white/10' : ''} ${
                        day === today
                          ? 'font-semibold text-amber'
                          : isOther
                            ? 'text-muted'
                            : 'text-primary'
                      }`}
                    >
                      {Number(day.slice(8))}
                      {hasRoom ? null : (
                        <span aria-hidden="true" className="flex h-1.5 gap-1">
                          {chips
                            .slice(0, chipsPerDay)
                            .map(({ entry, what }) => (
                              <span
                                key={`${what}-${entry.id}`}
                                className={`h-1.5 w-1.5 rounded-full ${
                                  what === 'film'
                                    ? 'bg-secondary'
                                    : entry.status === 'posted'
                                      ? 'bg-cyan'
                                      : 'bg-amber'
                                }`}
                              />
                            ))}
                        </span>
                      )}
                    </button>
                    {hasRoom && chips.length > 0 ? (
                      <ul className="mt-1 space-y-1">
                        {chips
                          .slice(
                            0,
                            chips.length > chipsPerDay
                              ? chipsPerDay - 1
                              : chipsPerDay,
                          )
                          .map(({ entry, what }) => (
                            <li key={`${what}-${entry.id}`}>
                              <EntryChip
                                entry={entry}
                                what={what}
                                isShort
                                onOpen={() => onEdit(entry)}
                                onDrag={setDragged}
                              />
                            </li>
                          ))}
                        {chips.length > chipsPerDay ? (
                          <li>
                            <button
                              type="button"
                              onClick={() => onPick(day)}
                              className="min-h-6 rounded-sm px-2 text-xs text-secondary transition-colors hover:text-cyan focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber"
                            >
                              {chips.length - chipsPerDay + 1} more
                              <span className="sr-only">
                                {' '}
                                on {formatDay(day)}
                              </span>
                            </button>
                          </li>
                        ) : null}
                      </ul>
                    ) : null}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-5 border-b border-white/10">
        <DayPlan {...props} />
      </div>
    </>
  );
}
