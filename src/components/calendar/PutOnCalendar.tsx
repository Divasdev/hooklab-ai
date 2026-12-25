import { CalendarPlus } from 'lucide-react';
import { useCallback, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { entryPath } from '../../config/routes';
import {
  useCalendar,
  useCalendarZone,
  useToday,
} from '../../hooks/useCalendar';
import type { PlanEntry } from '../../types/calendar';
import { formatDay } from '../../utils/dates';
import { newEntry, placeEntries } from '../../utils/planEntries';
import { formatTime } from '../../utils/timeZone';
import { showToast } from '../../utils/toast';
import { quietButton } from '../styles';
import { EntryDialog } from './EntryDialog';

interface PutOnCalendarProps {
  /** What a new entry for this script or project starts with. */
  fields: Partial<PlanEntry> & { title: string };
  className?: string;
}

/**
 * When a script or a project is planned for, with a link to it, or a button to
 * plan it. The same video isn't planned twice by accident that way.
 */
export function PutOnCalendar({
  fields,
  className = quietButton,
}: PutOnCalendarProps) {
  const navigate = useNavigate();
  const calendar = useCalendar();
  const { zone } = useCalendarZone();
  const today = useToday(zone);
  const [adding, setAdding] = useState<PlanEntry | null>(null);
  const close = useCallback(() => setAdding(null), []);

  // Not knowing what is planned, it could offer to plan the same video again.
  if (calendar.loading || calendar.error) return null;
  const planned = placeEntries(
    calendar.entries.filter(
      ({ scriptId, projectId }) =>
        (fields.scriptId && scriptId === fields.scriptId) ||
        (fields.projectId && projectId === fields.projectId),
    ),
    zone,
  );
  // The next one that isn't out yet, or else the last one that is.
  const next =
    planned.find(({ status }) => status !== 'posted') ?? planned.at(-1);

  if (next) {
    const { day, time } = next.shown;
    return (
      <Link to={entryPath(next.id)} className={className}>
        <CalendarPlus size={16} aria-hidden="true" />
        {day
          ? `${next.status === 'posted' ? 'Posted' : 'Planned for'} ${formatDay(day)}${time ? `, ${formatTime(time)}` : ''}`
          : 'In your plan, no day yet'}
      </Link>
    );
  }
  return (
    <>
      <button
        type="button"
        onClick={() => setAdding(newEntry(fields))}
        className={className}
      >
        <CalendarPlus size={16} aria-hidden="true" />
        Plan a day
      </button>
      {adding ? (
        <EntryDialog
          entry={adding}
          isNew
          zone={zone}
          today={today}
          onClose={close}
          onSave={(entry, change) => {
            const saved = { ...entry, ...change };
            void calendar.add(saved).then((done) => {
              if (!done) return;
              showToast('It is in your plan.', {
                action: {
                  label: 'Open the plan',
                  run: () => void navigate(entryPath(saved.id)),
                },
              });
            });
          }}
        />
      ) : null}
    </>
  );
}
