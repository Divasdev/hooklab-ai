import {
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Download,
  Globe,
  ListFilter,
  Plus,
  Sparkles,
  Table,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

import { EntryDialog } from '../components/calendar/EntryDialog';
import { ListView } from '../components/calendar/ListView';
import { MonthView } from '../components/calendar/MonthView';
import { OldWeekBanner } from '../components/calendar/OldWeekBanner';
import { useEntryActions } from '../components/calendar/useEntryActions';
import { useFollowFocus } from '../components/calendar/useFollowFocus';
import { WeekPlanner } from '../components/calendar/WeekPlanner';
import { WeekView } from '../components/calendar/WeekView';
import { ZoneDialog } from '../components/calendar/ZoneDialog';
import { ChoiceGroup } from '../components/ChoiceGroup';
import { Notice } from '../components/Notice';
import { PageHeader } from '../components/PageHeader';
import {
  plainIconButton,
  primaryButton,
  quietButton,
  secondaryButton,
  textLink,
} from '../components/styles';
import { Menu } from '../components/ui/Menu';
import { SelectField } from '../components/ui/SelectField';
import { SkeletonRows } from '../components/ui/Skeleton';
import { entryStatusLabels } from '../data/studio';
import { useAccountId, usePreferences } from '../hooks/useAccountData';
import { useCalendar, useCalendarZone, useToday } from '../hooks/useCalendar';
import { useLocalStore } from '../hooks/useLocalStore';
import { useProjects } from '../hooks/useProjects';
import {
  calendarViews,
  entryStatuses,
  type CalendarView,
  type EntryStatus,
  type PlanEntry,
} from '../types/calendar';
import { buildCalendarCsv, buildCalendarIcs } from '../utils/calendar';
import { addDays, formatDay, fromDay, isDay } from '../utils/dates';
import { downloadTextFile } from '../utils/export';
import type { OpenCreate } from '../utils/handoff';
import {
  newEntry,
  placeEntries,
  placeOf,
  type PlacedEntry,
} from '../utils/planEntries';
import type { OpenScript } from '../utils/scripts';
import { addMonths, isSameZone, weekOf, zoneName } from '../utils/timeZone';
import { showToast } from '../utils/toast';
import { weekDraftStore } from '../utils/weekBuilder';

const viewLabels: Record<CalendarView, string> = {
  list: 'List',
  week: 'Week',
  month: 'Month',
};

interface Place {
  view: CalendarView;
  /** Null follows today, also past midnight. */
  day: string | null;
  /** The planned video whose details are open. */
  entry: string | null;
  isPlanning: boolean;
}

const readPlace = (search: string): Place => {
  const params = new URLSearchParams(search);
  const day = params.get('day');
  return {
    view: calendarViews.find((view) => view === params.get('view')) ?? 'week',
    day: isDay(day) ? day : null,
    entry: params.get('entry'),
    isPlanning: params.has('create'),
  };
};

const addressOf = ({ view, day, entry, isPlanning }: Place): string => {
  const params = new URLSearchParams();
  if (view !== 'week') params.set('view', view);
  if (day) params.set('day', day);
  if (entry) params.set('entry', entry);
  if (isPlanning) params.set('create', '1');
  const search = params.toString();
  return `/app/plan${search ? `?${search}` : ''}`;
};

/** Opened from the plan itself, so closing it is going back. */
const fromPlan = { fromPlan: true };
const isFromPlan = (state: unknown): boolean =>
  (state as typeof fromPlan | null)?.fromPlan === true;

/** "21 – 27 Dec 2026", "28 Dec 2026 – 3 Jan 2027" */
const describeWeek = (days: string[]): string => {
  const [first, last] = [days[0], days[6]];
  const write = (day: string, options: Intl.DateTimeFormatOptions): string =>
    fromDay(day).toLocaleDateString('en-IN', { day: 'numeric', ...options });
  const sameYear = first.slice(0, 4) === last.slice(0, 4);
  const sameMonth = first.slice(0, 7) === last.slice(0, 7);
  return `${write(first, {
    ...(sameMonth ? {} : { month: 'short' }),
    ...(sameYear ? {} : { year: 'numeric' }),
  })} – ${write(last, { month: 'short', year: 'numeric' })}`;
};

interface PlanProps {
  active: boolean;
  onCreate: OpenCreate;
  onScript: OpenScript;
}

/** Every planned video, as a list, a week or a month. */
export function PlanPage({ active, onCreate, onScript }: PlanProps) {
  const { search, state } = useLocation() as { search: string; state: unknown };
  const navigate = useNavigate();
  const hasAccount = useAccountId() !== '';
  const calendar = useCalendar();
  const calendarZone = useCalendarZone();
  const { zone, device, chosen } = calendarZone;
  const today = useToday(zone);
  const { data: projects } = useProjects();
  const draft = useLocalStore(weekDraftStore);
  const actions = useEntryActions(calendar, zone, today, onCreate, onScript);

  // While hidden, the address belongs to another page.
  const [read, setRead] = useState(search);
  const [place, setPlace] = useState(() => readPlace(search));
  /** Going back takes a moment, and pressed twice it would leave the plan. */
  const [closing, setClosing] = useState(false);
  if (active && read !== search) {
    setRead(search);
    setPlace(readPlace(search));
    setClosing(false);
  }
  const go = useCallback(
    (change: Partial<Place>): void =>
      void navigate(addressOf({ ...place, entry: null, ...change }), {
        replace: true,
      }),
    [navigate, place],
  );
  /** The details of a video, or the planner: "Back" closes them again. */
  const openHere = (change: Partial<Place>): void =>
    void navigate(addressOf({ ...place, entry: null, ...change }), {
      state: fromPlan,
    });

  const [adding, setAdding] = useState<PlanEntry | null>(null);
  const [choosingZone, setChoosingZone] = useState(false);
  const [filtering, setFiltering] = useState(false);
  const [status, setStatus] = useState<EntryStatus | ''>('');
  const [projectId, setProjectId] = useState('');
  const closeAdding = useCallback(() => setAdding(null), []);
  const closeZone = useCallback(() => setChoosingZone(false), []);
  const pageRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const { entries } = calendar;
  const all = useMemo(() => placeEntries(entries, zone), [entries, zone]);
  const visible = useMemo(
    () =>
      all.filter(
        (entry) =>
          (!status || entry.status === status) &&
          (!projectId || entry.projectId === projectId),
      ),
    [all, status, projectId],
  );
  const usedProjects = (projects ?? []).filter(({ id }) =>
    all.some((entry) => entry.projectId === id),
  );
  const isFiltered = Boolean(status || projectId);

  const day = place.day ?? today;
  const week = weekOf(day);

  // Until the account's time zone is here, the hours would be another zone's.
  const knowsZone = !usePreferences().isPending || !hasAccount;
  const isReady = !calendar.loading && !calendar.error && knowsZone;
  const found = all.find(({ id }) => id === place.entry);
  // Deleted on another device while its details are open: they stay open, so
  // nothing that was typed is lost.
  const [held, setHeld] = useState<PlacedEntry | null>(null);
  const kept = found ?? (held?.id === place.entry ? held : null);
  if (kept !== held) setHeld(kept);

  const closeEntry = useCallback((): void => {
    if (closing) return;
    setClosing(true);
    if (isFromPlan(state)) void navigate(-1);
    else {
      // From a link: show the week the video is in.
      go({ day: place.day ?? kept?.shown.day ?? null });
    }
  }, [closing, state, navigate, go, place.day, kept]);

  useFollowFocus(pageRef, headingRef, active, visible);
  const wasPlanning = useRef(place.isPlanning);
  useEffect(() => {
    if (wasPlanning.current && !place.isPlanning && active) {
      window.scrollTo(0, 0);
      headingRef.current?.focus({ preventScroll: true });
    }
    wasPlanning.current = place.isPlanning;
  }, [active, place.isPlanning]);

  if (place.isPlanning) {
    return (
      <WeekPlanner
        calendar={calendar}
        zone={zone}
        today={today}
        onDone={(start) => go({ isPlanning: false, view: 'week', day: start })}
        onClose={() =>
          isFromPlan(state) ? void navigate(-1) : go({ isPlanning: false })
        }
      />
    );
  }

  const move = (by: 1 | -1): void =>
    go({
      day: place.view === 'month' ? addMonths(day, by) : addDays(day, by * 7),
    });
  const add = (on: string | null): void =>
    setAdding(newEntry({ title: '', day: on, projectId: projectId || null }));

  /** What is on screen: a list exports everything, a week that week. */
  const shownDays =
    place.view === 'list'
      ? null
      : place.view === 'week'
        ? [week[0], week[6]]
        : [`${day.slice(0, 7)}-01`, `${day.slice(0, 7)}-31`];
  const isOnScreen = (entry: PlanEntry): boolean => {
    if (!shownDays) return true;
    const isIn = (at: string | null): boolean =>
      at !== null && at >= shownDays[0] && at <= shownDays[1];
    return isIn(placeOf(entry, zone).day) || isIn(entry.filmDay);
  };
  const exported = visible.filter(isOnScreen);
  const fileName = `hooklab-plan-${shownDays ? shownDays[0] : today}`;
  const period = place.view === 'list' ? '' : ` in this ${place.view}`;
  const download = (kind: 'ics' | 'csv'): void => {
    // A calendar file has no place for a video without a day.
    const files = exported.filter(
      ({ day: on, filmDay }) => kind === 'csv' || on || filmDay,
    );
    if (files.length === 0) {
      showToast(
        kind === 'ics'
          ? `No video has a day${period}, so there is nothing to download.`
          : `Nothing is planned${period}, so there is nothing to download.`,
      );
    } else if (kind === 'ics') {
      downloadTextFile(
        `${fileName}.ics`,
        buildCalendarIcs(files),
        'text/calendar;charset=utf-8',
      );
    } else {
      downloadTextFile(
        `${fileName}.csv`,
        buildCalendarCsv(
          files,
          zone,
          new Map(projects?.map(({ id, title }) => [id, title])),
        ),
        'text/csv;charset=utf-8',
      );
    }
  };

  const addEntry = (entry: PlanEntry): void => {
    const fits =
      (!status || entry.status === status) &&
      (!projectId || entry.projectId === projectId);
    void calendar.add(entry).then((done) => {
      if (!done || (fits && isOnScreen(entry))) return;
      const on = placeOf(entry, zone).day;
      showToast(
        on
          ? `Planned for ${formatDay(on)}.`
          : 'It is in your plan, no day yet.',
        {
          action: {
            label: 'Show it',
            run: () => {
              setStatus('');
              setProjectId('');
              go({ view: on ? place.view : 'list', day: on });
            },
          },
        },
      );
    });
  };

  const views = {
    entries: visible,
    day,
    today,
    actions,
    onAdd: add,
    onEdit: ({ id }: PlanEntry) => openHere({ entry: id }),
  };

  return (
    <div ref={pageRef}>
      <PageHeader
        title="Plan"
        action={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => openHere({ isPlanning: true })}
              className={secondaryButton}
            >
              <Sparkles size={16} aria-hidden="true" />
              Create my week
            </button>
            <button
              type="button"
              onClick={() =>
                add(place.view === 'list' ? null : day < today ? today : day)
              }
              className={primaryButton}
            >
              <Plus size={17} aria-hidden="true" />
              Add a video
            </button>
          </div>
        }
      >
        What you film and post, and when. HookLab doesn't post for you.
      </PageHeader>

      {draft && draft.proposals.length > 0 ? (
        <p className="mt-4 text-sm leading-6 text-secondary">
          {draft.isApplying
            ? 'Adding your week was interrupted.'
            : 'You have a suggested week that is not in your plan yet.'}{' '}
          <button
            type="button"
            onClick={() => openHere({ isPlanning: true })}
            className={`${textLink} -my-3 min-h-11`}
          >
            {draft.isApplying ? 'Finish it' : 'Look at it'}
          </button>
        </p>
      ) : null}
      {hasAccount ? <OldWeekBanner calendar={calendar} /> : null}

      <div className="mt-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="flex items-center gap-1">
          {place.view === 'list' ? (
            <h2
              ref={headingRef}
              tabIndex={-1}
              className="font-display text-lg font-semibold text-primary outline-none"
            >
              All videos
            </h2>
          ) : (
            <>
              <button
                type="button"
                aria-label={
                  place.view === 'week' ? 'Week before' : 'Month before'
                }
                onClick={() => move(-1)}
                className={`${plainIconButton} -ml-3`}
              >
                <ChevronLeft size={20} aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label={
                  place.view === 'week' ? 'Week after' : 'Month after'
                }
                onClick={() => move(1)}
                className={plainIconButton}
              >
                <ChevronRight size={20} aria-hidden="true" />
              </button>
              <h2
                ref={headingRef}
                tabIndex={-1}
                aria-live="polite"
                className="mx-1 font-display text-lg font-semibold text-primary outline-none"
              >
                {place.view === 'week'
                  ? describeWeek(week)
                  : fromDay(day).toLocaleDateString('en-IN', {
                      month: 'long',
                      year: 'numeric',
                    })}
              </h2>
              {place.day &&
              (place.view === 'week'
                ? !week.includes(today)
                : day !== today) ? (
                <button
                  type="button"
                  onClick={() => go({ day: null })}
                  className={quietButton}
                >
                  Today
                </button>
              ) : null}
            </>
          )}
        </div>
        <ChoiceGroup
          label="Show as"
          labelHidden
          values={calendarViews}
          selectedValue={place.view}
          formatValue={(view) => viewLabels[view]}
          onChange={(view) => go({ view })}
        />
      </div>

      <div className="mb-3 mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
        <button
          type="button"
          aria-expanded={filtering}
          onClick={() => setFiltering((value) => !value)}
          className={`${quietButton} -ml-2`}
        >
          <ListFilter size={16} aria-hidden="true" />
          {isFiltered ? 'Filter (on)' : 'Filter'}
        </button>
        <Menu
          label="Download"
          align="start"
          buttonClassName={quietButton}
          items={[
            {
              label: 'Calendar file',
              Icon: CalendarPlus,
              onSelect: () => download('ics'),
            },
            {
              label: 'Spreadsheet',
              Icon: Table,
              onSelect: () => download('csv'),
            },
          ]}
        >
          <Download size={16} aria-hidden="true" />
          Download
        </Menu>
        <button
          type="button"
          onClick={() => setChoosingZone(true)}
          className={`${quietButton} text-left`}
        >
          <Globe
            size={16}
            aria-hidden="true"
            className="shrink-0 max-sm:hidden"
          />
          <span>
            Times in {zoneName(zone)}
            {chosen && !isSameZone(chosen, device)
              ? `, this device is in ${zoneName(device)}`
              : ''}
          </span>
        </button>
      </div>
      {filtering ? (
        <div className="mb-5 grid max-w-xl items-end gap-4 sm:grid-cols-[1fr_1fr_auto]">
          <SelectField
            label="Status"
            value={status}
            options={entryStatuses}
            formatValue={(value) => entryStatusLabels[value]}
            emptyLabel="Any"
            onChange={setStatus}
          />
          {usedProjects.length > 0 ? (
            <SelectField
              label="Project"
              value={projectId}
              options={usedProjects.map(({ id }) => id)}
              formatValue={(id) =>
                usedProjects.find((project) => project.id === id)?.title ?? ''
              }
              emptyLabel="Any"
              onChange={setProjectId}
            />
          ) : null}
          {isFiltered ? (
            <button
              type="button"
              onClick={() => {
                setStatus('');
                setProjectId('');
              }}
              className={quietButton}
            >
              Show all
            </button>
          ) : null}
        </div>
      ) : null}

      {calendar.loading || !knowsZone ? (
        <SkeletonRows rows={5} label="Loading your plan" />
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
      ) : (
        <>
          {place.view === 'week' ? (
            <WeekView {...views} />
          ) : place.view === 'month' ? (
            <MonthView {...views} onPick={(picked) => go({ day: picked })} />
          ) : visible.length > 0 ? (
            <ListView {...views} />
          ) : (
            <p className="max-w-[60ch] py-3 text-sm leading-6 text-secondary">
              {isFiltered
                ? 'Nothing planned fits this filter.'
                : 'Nothing is planned yet. Add a video, with or without a day, or let “Create my week” suggest one from your scripts and ideas.'}
            </p>
          )}
          {place.view !== 'list' ? (
            <Waiting
              late={visible.filter(
                (entry) =>
                  entry.status !== 'posted' &&
                  entry.shown.day !== null &&
                  entry.shown.day < today &&
                  entry.shown.day < (shownDays?.[0] ?? today),
              )}
              undated={visible.filter(
                (entry) =>
                  entry.shown.day === null && entry.status !== 'posted',
              )}
              onShow={() => go({ view: 'list' })}
            />
          ) : null}
        </>
      )}

      {!active || !place.entry || !isReady || closing ? null : kept ? (
        <EntryDialog
          key={kept.id}
          entry={kept}
          isNew={false}
          isGone={!found}
          zone={zone}
          today={today}
          work={actions.work}
          onClose={closeEntry}
          onDelete={found && (() => void calendar.remove(kept))}
          onSave={(entry, change) => {
            if (found) actions.save(entry, change);
            else addEntry({ ...entry, ...change });
          }}
        />
      ) : (
        <MissingEntry onClose={closeEntry} />
      )}
      {active && adding ? (
        <EntryDialog
          entry={adding}
          isNew
          zone={zone}
          today={today}
          onClose={closeAdding}
          onSave={(entry, change) => addEntry({ ...entry, ...change })}
        />
      ) : null}
      {active && choosingZone ? (
        <ZoneDialog calendarZone={calendarZone} onClose={closeZone} />
      ) : null}
    </div>
  );
}

/** What a week or a month can't show: videos before it, and without a day. */
function Waiting({
  late,
  undated,
  onShow,
}: {
  late: readonly PlanEntry[];
  undated: readonly PlanEntry[];
  onShow: () => void;
}) {
  const parts = [
    late.length > 0 ? `${late.length} late` : '',
    undated.length > 0 ? `${undated.length} without a day` : '',
  ].filter(Boolean);
  if (parts.length === 0) return null;
  return (
    <p className="mt-4 text-sm leading-6 text-secondary">
      Also in your plan: {parts.join(' and ')}.{' '}
      <button
        type="button"
        onClick={onShow}
        className={`${textLink} -my-3 min-h-11`}
      >
        Show them
      </button>
    </p>
  );
}

function MissingEntry({ onClose }: { onClose: () => void }) {
  return (
    <div className="mt-5">
      <Notice
        action={
          <button type="button" onClick={onClose} className={quietButton}>
            Close
          </button>
        }
      >
        That video isn't in your plan any more, or it is in another account.
      </Notice>
    </div>
  );
}
