import { Link } from 'react-router-dom';

import { EntryStatus } from '../components/calendar/EntryStatus';
import { PageHeader } from '../components/PageHeader';
import { quietButton, sectionTitle } from '../components/styles';
import { Notice } from '../components/Notice';
import { SkeletonRows } from '../components/ui/Skeleton';
import { projectPath, scriptsPath } from '../config/routes';
import { useCalendar, useCalendarZone, useToday } from '../hooks/useCalendar';
import { useProjects } from '../hooks/useProjects';
import { formatDay } from '../utils/dates';
import { placeEntries, type PlacedEntry } from '../utils/planEntries';
import { formatTime } from '../utils/timeZone';

const doneShown = 20;

/** The team's plan for someone who only reads: what comes, and what went out. */
export function PlanReader() {
  const calendar = useCalendar();
  const { zone } = useCalendarZone();
  const today = useToday(zone);
  const { data: projects } = useProjects();
  const entries = placeEntries(calendar.entries, zone);
  const isDone = ({ status, shown }: PlacedEntry): boolean =>
    status === 'posted' || (shown.day !== null && shown.day < today);

  const section = (title: string, items: PlacedEntry[]) =>
    items.length > 0 ? (
      <section aria-label={title}>
        <h2 className={`${sectionTitle} mb-1`}>{title}</h2>
        <ul className="divide-y divide-white/10 border-y border-white/10">
          {items.map((entry) => {
            const project = projects?.find(({ id }) => id === entry.projectId);
            return (
              <li key={entry.id} className="py-3">
                <p className="break-words text-base font-medium text-primary">
                  {entry.title}
                </p>
                <p className="mt-0.5 flex flex-wrap gap-x-3 text-sm leading-6 text-secondary">
                  <span>
                    {entry.shown.day
                      ? `${formatDay(entry.shown.day)}${entry.shown.time ? `, ${formatTime(entry.shown.time)}` : ''}`
                      : 'No day yet'}
                  </span>
                  {entry.filmDay ? (
                    <span>Filmed {formatDay(entry.filmDay)}</span>
                  ) : null}
                  {entry.platform ? <span>{entry.platform}</span> : null}
                  <EntryStatus status={entry.status} />
                </p>
                {project || entry.scriptId ? (
                  <div className="-mx-2 flex flex-wrap">
                    {project ? (
                      <Link
                        to={projectPath(project.id)}
                        className={quietButton}
                      >
                        {project.title}
                      </Link>
                    ) : null}
                    {entry.scriptId ? (
                      <Link
                        to={scriptsPath(true, entry.scriptId)}
                        className={quietButton}
                      >
                        Read the script
                      </Link>
                    ) : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      </section>
    ) : null;

  return (
    <div>
      <PageHeader title="Plan">
        What the team films and posts, and when. Times are in{' '}
        {zone.replace(/_/g, ' ')}.
      </PageHeader>
      <div className="mt-8 space-y-9">
        {calendar.loading ? (
          <SkeletonRows label="Loading the plan" />
        ) : calendar.error ? (
          <Notice
            action={
              <button
                type="button"
                onClick={calendar.retry}
                className={quietButton}
              >
                Try again
              </button>
            }
          >
            {calendar.error}
          </Notice>
        ) : entries.length === 0 ? (
          <p className="text-sm leading-6 text-secondary">
            Nothing is planned yet.
          </p>
        ) : (
          <>
            {section(
              'Coming up',
              entries.filter((entry) => !isDone(entry) && entry.shown.day),
            )}
            {section(
              'No day yet',
              entries.filter((entry) => !isDone(entry) && !entry.shown.day),
            )}
            {section(
              'Before today',
              entries.filter(isDone).reverse().slice(0, doneShown),
            )}
          </>
        )}
      </div>
    </div>
  );
}
