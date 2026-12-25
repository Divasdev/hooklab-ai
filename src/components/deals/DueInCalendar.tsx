import { CalendarClock, CalendarPlus } from 'lucide-react';
import { Link } from 'react-router-dom';

import { entryPath } from '../../config/routes';
import { useCalendar, useCalendarZone } from '../../hooks/useCalendar';
import type { Deal, Deliverable } from '../../types/deals';
import { formatDay } from '../../utils/dates';
import { entryFor, originOf } from '../../utils/deals';
import { moveTo, placeOf } from '../../utils/planEntries';
import { quietButton } from '../styles';

/**
 * Puts the due day in the calendar, once. After that it is a normal entry of
 * the calendar, so a new due day is offered there and not forced on it.
 */
export function DueInCalendar({
  deal,
  deliverable,
  canEdit,
}: {
  deal: Deal;
  deliverable: Deliverable;
  canEdit: boolean;
}) {
  const calendar = useCalendar();
  const { zone } = useCalendarZone();
  const { dueDay, title } = deliverable;
  if (calendar.loading || calendar.error) return null;

  const id = originOf(deliverable);
  const entry = calendar.entries.find((item) => item.id === id);
  if (!entry) {
    return dueDay && canEdit ? (
      <button
        type="button"
        aria-label={`Put in calendar: ${title}`}
        onClick={() => void calendar.add(entryFor(deal, deliverable))}
        className={quietButton}
      >
        <CalendarPlus size={16} aria-hidden="true" />
        Put in calendar
      </button>
    ) : null;
  }
  const { day } = placeOf(entry, zone);
  return (
    <>
      <Link to={entryPath(id)} className={quietButton}>
        <CalendarClock size={16} aria-hidden="true" />
        {day ? `In your calendar, ${formatDay(day)}` : 'In your calendar'}
      </Link>
      {canEdit && dueDay && day !== dueDay && entry.status !== 'posted' ? (
        <button
          type="button"
          onClick={() => void calendar.change(id, moveTo(entry, dueDay, zone))}
          className={quietButton}
        >
          Move it to {formatDay(dueDay)}
        </button>
      ) : null}
    </>
  );
}
