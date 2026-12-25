import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { entryPath } from '../config/routes';
import { useCalendar, useCalendarZone, useToday } from '../hooks/useCalendar';
import type { OpenCreate } from '../utils/handoff';
import { placeEntries } from '../utils/planEntries';
import { openSteps } from '../utils/plannedSteps';
import type { OpenScript } from '../utils/scripts';
import { EntryRow } from './calendar/EntryRow';
import { useEntryActions } from './calendar/useEntryActions';
import { quietButton } from './styles';

/** What the calendar says for today. Nothing is shown on a free day. */
export function PlannedToday({
  onCreate,
  onScript,
}: {
  onCreate: OpenCreate;
  onScript: OpenScript;
}) {
  const navigate = useNavigate();
  const calendar = useCalendar();
  const { zone } = useCalendarZone();
  const today = useToday(zone);
  const actions = useEntryActions(calendar, zone, today, onCreate, onScript);
  const { entries } = calendar;
  const steps = useMemo(
    () => openSteps(placeEntries(entries, zone), [today]),
    [entries, zone, today],
  );
  if (steps.length === 0) return null;

  return (
    <section aria-label="In your plan for today" className="mt-6 max-w-3xl">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-base font-semibold text-primary">
          In your plan for today
        </h2>
        <Link to="/app/plan" className={`${quietButton} -mr-2`}>
          Open plan
        </Link>
      </div>
      <ul className="divide-y divide-white/10 border-y border-white/10">
        {steps.map(({ entry, isFilming }) => (
          <EntryRow
            key={entry.id}
            entry={entry}
            isFilming={isFilming}
            actions={actions}
            onEdit={() => void navigate(entryPath(entry.id))}
          />
        ))}
      </ul>
    </section>
  );
}
