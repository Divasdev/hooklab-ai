import { ArrowLeft, LoaderCircle, Plus, Sparkles } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';

import { goalLabels } from '../../data/scripts';
import { useAccount } from '../../hooks/useAccount';
import type { Calendar } from '../../hooks/useCalendar';
import { useLocalStore } from '../../hooks/useLocalStore';
import { useProjects } from '../../hooks/useProjects';
import { useSavedIdeas } from '../../hooks/useSavedIdeas';
import { useScripts } from '../../hooks/useScripts';
import { getWorkspaceId } from '../../lib/accountScope';
import { errorMessage } from '../../services/api';
import { cloudMessage } from '../../services/cloud';
import { planWeek } from '../../services/studioApi';
import { entryLimits } from '../../types/calendar';
import { purposes } from '../../types/studio';
import { formatResetIn, remaining } from '../../utils/account';
import { countEvent } from '../../utils/appEvents';
import { formatDay, fromDay } from '../../utils/dates';
import {
  minutesFor,
  placeAt,
  placeEntries,
  placeOf,
} from '../../utils/planEntries';
import { formatTime, isTime, zoneName } from '../../utils/timeZone';
import { showToast } from '../../utils/toast';
import {
  buildWeek,
  candidateFromIdea,
  findCandidates,
  freeMinutes,
  moveFilmDays,
  openPlaces,
  suggestStart,
  weekDays,
  weekDraftStore,
  weekLimits,
  wishesStore,
  type Origin,
  type Proposal,
  type WeekDraft,
  type WeekWishes,
} from '../../utils/weekBuilder';
import { profileStore, titlesToAvoid } from '../../utils/workspace';
import { ChoiceGroup } from '../ChoiceGroup';
import { Notice } from '../Notice';
import { ProOffer } from '../ProOffer';
import {
  field,
  primaryButton,
  quietButton,
  secondaryButton,
  sectionTitle,
  textLink,
} from '../styles';
import { DayInput } from '../ui/DayInput';
import { Field } from '../ui/Field';
import { MultiChoice } from '../ui/MultiChoice';

const videoCounts = Array.from(
  { length: weekLimits.videos },
  (_, index) => index + 1,
);
const minuteChoices = [30, 60, 120, 180, 240, 360] as const;

const lengthOf = (minutes: number): string => {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [
    hours > 0 ? `${hours} h` : '',
    rest > 0 || hours === 0 ? `${rest} min` : '',
  ]
    .filter(Boolean)
    .join(' ');
};

const originLabels: Record<Origin, string> = {
  draft: 'Waiting for a day',
  script: 'Your script',
  project: 'Your project',
  idea: 'Saved idea',
  ai: 'New idea',
};

interface WeekPlannerProps {
  calendar: Calendar;
  zone: string;
  today: string;
  /** Back to the calendar, on the week that was planned. */
  onDone: (start: string) => void;
  onClose: () => void;
}

/**
 * Create my week: wishes first, then a suggestion made of the creator's own
 * work. Nothing reaches the calendar before "Add" is pressed.
 */
export function WeekPlanner(props: WeekPlannerProps) {
  const draft = useLocalStore(weekDraftStore);
  const [asking, setAsking] = useState(draft === null);
  const isAsking = asking || !draft;
  const headingRef = useRef<HTMLHeadingElement>(null);
  // The button that leads on is at the bottom, and the next part starts here.
  useEffect(() => {
    window.scrollTo(0, 0);
    headingRef.current?.focus({ preventScroll: true });
  }, [isAsking]);
  return (
    <div>
      <button
        type="button"
        onClick={props.onClose}
        className={`${quietButton} -mx-2 -mt-2 mb-1`}
      >
        <ArrowLeft size={16} aria-hidden="true" />
        Plan
      </button>
      <h1
        ref={headingRef}
        tabIndex={-1}
        className="font-display text-[1.75rem] font-semibold leading-tight tracking-[-0.01em] text-primary outline-none"
      >
        Create my week
      </h1>
      {isAsking ? (
        <WishesForm
          {...props}
          before={draft}
          onSuggested={() => setAsking(false)}
        />
      ) : (
        <Preview
          {...props}
          draft={draft}
          onChangeWishes={() => setAsking(true)}
        />
      )}
    </div>
  );
}

function WishesForm({
  calendar,
  zone,
  today,
  before,
  onSuggested,
}: WeekPlannerProps & { before: WeekDraft | null; onSuggested: () => void }) {
  const scripts = useScripts();
  const projects = useProjects();
  const ideas = useSavedIdeas();
  const [start, setStart] = useState(
    // An old suggestion can be for days that are over.
    () =>
      before && before.start >= today ? before.start : suggestStart(today),
  );
  const [wishes, setWishes] = useState<WeekWishes>(() => {
    const last = before?.wishes ?? wishesStore.get();
    return { ...last, filmDays: moveFilmDays(last.filmDays, start) };
  });
  const [problem, setProblem] = useState('');
  const [startProblem, setStartProblem] = useState('');
  const daysRef = useRef<HTMLDivElement>(null);
  const set = (change: Partial<WeekWishes>): void => {
    setWishes((current) => ({ ...current, ...change }));
    setProblem('');
  };

  const placed = placeEntries(calendar.entries, zone);
  const days = weekDays(start);
  const planned = placed.filter(
    ({ shown }) => shown.day !== null && days.includes(shown.day),
  ).length;
  const isLoading =
    calendar.loading ||
    scripts.isLoading ||
    projects.isLoading ||
    ideas.loading;

  const moveStart = (day: string): void => {
    setStart(day);
    setStartProblem('');
    set({ filmDays: moveFilmDays(wishes.filmDays, day) });
  };

  const suggest = (event: FormEvent): void => {
    event.preventDefault();
    if (isLoading) return;
    if (start < today) {
      // The page was left open over midnight, or an old suggestion is changed.
      moveStart(today);
      setStartProblem('Those days are over, so the week starts today now.');
      return;
    }
    if (wishes.filmDays.length === 0) {
      setProblem('Pick at least one day you can film.');
      daysRef.current?.querySelector('button')?.focus();
      return;
    }
    wishesStore.set({ ...wishes, topic: '' });
    weekDraftStore.set({
      start,
      wishes,
      isApplying: false,
      ...buildWeek({
        start,
        wishes,
        entries: placed,
        zone,
        candidates: findCandidates(calendar.entries, {
          scripts: scripts.data ?? [],
          projects: projects.data ?? [],
          ideas: ideas.ideas,
        }),
      }),
    });
    countEvent('plan_made');
    onSuggested();
  };

  return (
    <form noValidate onSubmit={suggest} className="mt-1.5 max-w-2xl space-y-6">
      <p className="max-w-[60ch] text-sm leading-6 text-secondary">
        Your scripts, projects, saved ideas and videos without a day are spread
        over the week, as far as your filming time reaches. You see it first and
        choose what goes in the calendar.
      </p>
      <div className="max-w-52">
        <Field label="The week from" error={startProblem}>
          {(control) => (
            <DayInput
              {...control}
              required
              min={today}
              value={start}
              onChange={(day) => {
                if (day >= today) moveStart(day);
                else setStartProblem('Only a week from today on.');
              }}
              className={field}
            />
          )}
        </Field>
      </div>
      <div>
        <ChoiceGroup
          label="How many videos should go online?"
          values={videoCounts}
          selectedValue={wishes.videos}
          onChange={(videos) => set({ videos })}
        />
        {planned > 0 ? (
          <p className="mt-2 text-sm text-secondary">
            {planned === 1
              ? '1 is planned that week already.'
              : `${planned} are planned that week already.`}
          </p>
        ) : null}
      </div>
      <div ref={daysRef}>
        <MultiChoice
          label="When can you film?"
          values={days}
          selected={wishes.filmDays}
          formatValue={(day) =>
            fromDay(day).toLocaleDateString('en-IN', {
              weekday: 'short',
              day: 'numeric',
            })
          }
          onChange={(filmDays) => set({ filmDays: [...filmDays].sort() })}
        />
        {problem ? (
          <p role="alert" className="mt-1.5 text-sm text-amber">
            {problem}
          </p>
        ) : null}
      </div>
      <ChoiceGroup
        label="How long on each of those days?"
        values={
          minuteChoices.some((minutes) => minutes === wishes.minutes)
            ? minuteChoices
            : [...minuteChoices, wishes.minutes].sort((a, b) => a - b)
        }
        selectedValue={wishes.minutes}
        formatValue={lengthOf}
        onChange={(minutes) => set({ minutes })}
      />
      <MultiChoice
        label="What should the videos do?"
        hint="(optional)"
        values={purposes}
        selected={wishes.goals}
        formatValue={(goal) => goalLabels[goal]}
        onChange={(goals) => set({ goals })}
      />
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_11rem]">
        <Field label="What is the week about?" optional>
          {(control) => (
            <input
              {...control}
              type="text"
              maxLength={weekLimits.topic}
              value={wishes.topic}
              placeholder="Exam week, a new product, one trip"
              onChange={(event) => set({ topic: event.target.value })}
              className={field}
            />
          )}
        </Field>
        <Field label="Post at" optional hint={`In ${zoneName(zone)}`}>
          {(control) => (
            <input
              {...control}
              type="time"
              value={wishes.time ?? ''}
              onChange={({ target: { value } }) =>
                set({ time: isTime(value) ? value : null })
              }
              className={field}
            />
          )}
        </Field>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <button type="submit" disabled={isLoading} className={primaryButton}>
          {isLoading ? 'Loading your work…' : 'Suggest a week'}
        </button>
        {before && before.proposals.length > 0 ? (
          <p className="text-sm text-secondary">
            This replaces the suggestion you have now.
          </p>
        ) : null}
      </div>
    </form>
  );
}

function Preview({
  calendar,
  zone,
  today,
  draft,
  onDone,
  onClose,
  onChangeWishes,
}: WeekPlannerProps & { draft: WeekDraft; onChangeWishes: () => void }) {
  const { status } = useAccount();
  const profile = useLocalStore(profileStore);
  const saved = useSavedIdeas();
  const [busy, setBusy] = useState<'ideas' | 'saving' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { start, wishes, proposals, leftOut } = draft;
  const days = weekDays(start);

  const known = new Set(calendar.entries.map(({ id }) => id));
  /** A new one that is in the calendar has nothing left to add. */
  const isDone = ({ origin, entry }: Proposal): boolean =>
    origin !== 'draft' && known.has(entry.id);
  /** An entry that was deleted since has nowhere to go. */
  const isGone = ({ origin, entry }: Proposal): boolean =>
    origin === 'draft' && !known.has(entry.id);
  const open = proposals.filter((item) => !isDone(item) && !isGone(item));
  const chosen = open.filter((item) => item.chosen);
  const added = new Set(chosen.map(({ entry }) => entry.id));
  const together = placeEntries(
    [
      ...calendar.entries.filter(({ id }) => !added.has(id)),
      ...chosen.map(({ entry }) => entry),
    ],
    zone,
  );
  const already = placeEntries(calendar.entries, zone).filter(
    ({ id, shown }) =>
      shown.day !== null && days.includes(shown.day) && !added.has(id),
  );
  const free = openPlaces(wishes, start, together);
  const filmDays = [
    ...new Set([
      ...wishes.filmDays,
      ...chosen.flatMap(({ entry }) =>
        entry.filmDay && minutesFor(entry) > 0 ? [entry.filmDay] : [],
      ),
    ]),
  ].sort();
  const used = (day: string): number =>
    together
      .filter(({ filmDay }) => filmDay === day)
      .reduce((sum, entry) => sum + minutesFor(entry), 0);

  const update = (id: string, change: (item: Proposal) => Proposal): void => {
    weekDraftStore.set(
      (current) =>
        current && {
          ...current,
          proposals: current.proposals.map((item) =>
            item.entry.id === id ? change(item) : item,
          ),
        },
    );
  };

  const plansLeft = remaining(status, 'plan');
  const isPro = status?.plan === 'pro';

  const fill = async (): Promise<void> => {
    if (busy) return;
    const owner = getWorkspaceId();
    setBusy('ideas');
    setError(null);
    try {
      const minutes = [...freeMinutes(wishes, together).values()].reduce(
        (sum, left) => sum + left,
        0,
      );
      const videos = await planWeek({
        videos: free,
        planned: together
          .filter(({ shown }) => shown.day && days.includes(shown.day))
          .map(({ title }) => title)
          .slice(0, 7),
        avoid: titlesToAvoid(saved.ideas),
        ...(wishes.topic.trim() ? { theme: wishes.topic.trim() } : {}),
        ...(wishes.goals.length > 0 ? { goals: wishes.goals } : {}),
        ...(minutes > 0 ? { minutes } : {}),
      });
      const suggestion = buildWeek({
        start,
        wishes: { ...wishes, topic: '', goals: [] },
        entries: together,
        candidates: videos.map((video) => candidateFromIdea(video, 'ai')),
        zone,
        placeAll: true,
      });
      // Someone else may be signed in by now, or another week is being planned.
      if (getWorkspaceId() !== owner) return;
      weekDraftStore.set((current) =>
        current?.start !== start
          ? current
          : {
              ...current,
              proposals: [...current.proposals, ...suggestion.proposals],
            },
      );
    } catch (caught) {
      if (getWorkspaceId() === owner) setError(errorMessage(caught));
    } finally {
      setBusy(null);
    }
  };

  const apply = async (): Promise<void> => {
    if (busy || chosen.length === 0) return;
    const owner = getWorkspaceId();
    setBusy('saving');
    setError(null);
    // Written down first, so a closed browser can't leave this half-known.
    weekDraftStore.set(
      (current) => current && { ...current, isApplying: true },
    );
    try {
      await calendar.apply(
        chosen
          .filter(({ origin }) => origin !== 'draft')
          .map(({ entry }) => entry),
        chosen
          .filter(({ origin }) => origin === 'draft')
          .map(({ entry }) => ({
            id: entry.id,
            change: {
              status: entry.status,
              day: entry.day,
              time: entry.time,
              zone: entry.zone,
              filmDay: entry.filmDay,
              filmMinutes: entry.filmMinutes,
            },
          })),
      );
      if (getWorkspaceId() !== owner) return;
      weekDraftStore.set(null);
      showToast(
        chosen.length === 1
          ? '1 video is in your plan.'
          : `${chosen.length} videos are in your plan.`,
      );
      onDone(start);
    } catch (caught) {
      if (getWorkspaceId() === owner) setError(cloudMessage(caught));
    } finally {
      setBusy(null);
    }
  };

  const discard = (): void => {
    const owner = getWorkspaceId();
    const before = weekDraftStore.get();
    weekDraftStore.set(null);
    showToast('The suggestion is gone. Your plan is as it was.', {
      action: {
        label: 'Undo',
        run: () => {
          if (getWorkspaceId() === owner) weekDraftStore.set(before);
        },
      },
    });
    onClose();
  };

  /** Everything picked is in the calendar, only the answer never arrived. */
  const isFinished =
    busy === null &&
    chosen.length === 0 &&
    proposals.some(isDone) &&
    (draft.isApplying || open.length === 0);
  const finish = (): void => {
    weekDraftStore.set(null);
    onDone(start);
  };

  return (
    <div className="mt-1.5">
      <p className="text-sm leading-6 text-secondary">
        {formatDay(days[0])} to {formatDay(days[6])}.
        {draft.isApplying || isFinished || proposals.length === 0
          ? ''
          : ' None of this is in your calendar yet.'}
      </p>

      {isFinished ? (
        <p className="mt-4 text-sm leading-6 text-primary">
          Everything you picked is in your plan.
        </p>
      ) : draft.isApplying && busy !== 'saving' && !error ? (
        <div className="mt-4 max-w-3xl">
          <Notice>
            Adding this week was interrupted. Press “Add” again to finish. What
            is in your calendar already isn't added twice.
          </Notice>
        </div>
      ) : null}

      <div className="mt-6 grid gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <section aria-label="Suggested videos" className="min-w-0">
          {proposals.length === 0 ? (
            <p className="max-w-[60ch] text-sm leading-6 text-secondary">
              {free === 0
                ? `You asked for ${wishes.videos === 1 ? '1 video' : `${wishes.videos} videos`} and that week already has ${already.length}. ${already.length < weekLimits.videos ? 'Ask for more, or pick' : 'Pick'} another week.`
                : leftOut.length > 0
                  ? 'Your own work takes longer to film than the time you have.'
                  : 'You have no scripts, projects or saved ideas waiting.'}
            </p>
          ) : (
            <ul className="divide-y divide-white/10 border-y border-white/10">
              {proposals.map((item) => (
                <ProposalRow
                  key={item.entry.id}
                  item={item}
                  state={isDone(item) ? 'done' : isGone(item) ? 'gone' : 'open'}
                  zone={zone}
                  today={today}
                  disabled={busy === 'saving'}
                  onChange={(change) => update(item.entry.id, change)}
                />
              ))}
            </ul>
          )}

          {free > 0 ? (
            <div className="mt-6">
              <h2 className="text-base font-semibold text-primary">
                {free === 1
                  ? '1 place is still free'
                  : `${free} places are still free`}
              </h2>
              {isPro && !profile ? (
                <p className="mt-1 text-sm leading-6 text-secondary">
                  <Link to="/app/setup" className={textLink}>
                    Say what you make
                  </Link>{' '}
                  and new ideas can fill {free === 1 ? 'it' : 'them'}.
                </p>
              ) : isPro ? (
                <>
                  <p className="mt-1 max-w-[60ch] text-sm leading-6 text-secondary">
                    {plansLeft === 0 && status
                      ? `No weekly plans left today. New ones come in ${formatResetIn(status.resetAt)}.`
                      : `New ideas that fit your goals and your filming time can fill ${free === 1 ? 'it' : 'them'}. That uses one weekly plan.`}
                  </p>
                  <button
                    type="button"
                    disabled={busy !== null || plansLeft === 0}
                    onClick={() => void fill()}
                    className={`${secondaryButton} mt-3`}
                  >
                    {busy === 'ideas' ? (
                      <LoaderCircle
                        size={16}
                        aria-hidden="true"
                        className="animate-spin"
                      />
                    ) : (
                      <Sparkles size={16} aria-hidden="true" />
                    )}
                    {busy === 'ideas'
                      ? 'Finding videos…'
                      : 'Fill with new ideas'}
                  </button>
                </>
              ) : status ? (
                <div className="mt-1 max-w-md">
                  <p className="mb-4 text-sm leading-6 text-secondary">
                    Save an idea or start a script and suggest again. With Pro,
                    new ideas can fill the rest: each with a first line and
                    shots, made for your goals and filming time.
                  </p>
                  <ProOffer source="plan_page" />
                  <p className="mt-3 text-sm text-secondary">
                    Have a Pro key?{' '}
                    <Link to="/app/you#plan" className={textLink}>
                      Enter it here
                    </Link>
                  </p>
                </div>
              ) : null}
            </div>
          ) : null}
          {error && !isFinished ? (
            <div className="mt-8 max-w-3xl">
              <Notice>
                {error}
                {draft.isApplying
                  ? ' Press “Add” again to finish. Nothing is added twice.'
                  : ''}
              </Notice>
            </div>
          ) : null}
          <div
            className={`flex flex-wrap items-center gap-3 ${error && !isFinished ? 'mt-4' : 'mt-8'}`}
          >
            {isFinished ? (
              <button type="button" onClick={finish} className={primaryButton}>
                Show my plan
              </button>
            ) : proposals.length > 0 ? (
              <button
                type="button"
                disabled={busy !== null || chosen.length === 0}
                onClick={() => void apply()}
                className={primaryButton}
              >
                {busy === 'saving' ? (
                  <LoaderCircle
                    size={16}
                    aria-hidden="true"
                    className="animate-spin"
                  />
                ) : (
                  <Plus size={17} aria-hidden="true" />
                )}
                {busy === 'saving'
                  ? 'Adding…'
                  : chosen.length === 0
                    ? 'Add to the plan'
                    : chosen.length === 1
                      ? 'Add 1 video to the plan'
                      : `Add ${chosen.length} videos to the plan`}
              </button>
            ) : null}
            <button
              type="button"
              disabled={busy !== null}
              onClick={onChangeWishes}
              className={proposals.length > 0 ? secondaryButton : primaryButton}
            >
              Change what I want
            </button>
            {proposals.length > 0 && !isFinished ? (
              <button
                type="button"
                disabled={busy !== null}
                onClick={discard}
                className={quietButton}
              >
                Discard
              </button>
            ) : null}
          </div>
        </section>

        <section aria-label="The whole week" className="min-w-0 space-y-6">
          <div>
            <h2 className={sectionTitle}>Filming</h2>
            {filmDays.length === 0 ? (
              <p className="mt-1 text-sm text-secondary">Nothing to film.</p>
            ) : (
              <ul className="mt-2 space-y-1.5 text-sm">
                {filmDays.map((day) => {
                  const minutes = used(day);
                  const room = wishes.filmDays.includes(day)
                    ? wishes.minutes
                    : 0;
                  return (
                    <li key={day} className="flex justify-between gap-4">
                      <span className="text-primary">{formatDay(day)}</span>
                      <span
                        className={
                          minutes > room ? 'text-amber' : 'text-secondary'
                        }
                      >
                        {room > 0
                          ? `${lengthOf(minutes)} of ${lengthOf(room)}`
                          : `${lengthOf(minutes)}, not a filming day`}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          {already.length > 0 ? (
            <div>
              <h2 className={sectionTitle}>Already planned</h2>
              <ul className="mt-2 space-y-1.5 text-sm leading-6">
                {already.slice(0, 8).map(({ id, title, shown }) => (
                  <li key={id}>
                    <span className="text-secondary">
                      {shown.day ? formatDay(shown.day) : ''}
                      {shown.time ? `, ${formatTime(shown.time)}` : ''}
                    </span>{' '}
                    {title}
                  </li>
                ))}
              </ul>
              {already.length > 8 ? (
                <p className="mt-1.5 text-sm text-secondary">
                  and {already.length - 8} more
                </p>
              ) : null}
            </div>
          ) : null}
          {leftOut.length > 0 ? (
            <div>
              <h2 className={sectionTitle}>No time to film</h2>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6 text-secondary marker:text-muted">
                {leftOut.slice(0, 6).map((title, index) => (
                  <li key={`${index}-${title}`}>{title}</li>
                ))}
              </ul>
              {leftOut.length > 6 ? (
                <p className="mt-1 text-sm text-secondary">
                  and {leftOut.length - 6} more
                </p>
              ) : null}
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}

function ProposalRow({
  item,
  state,
  zone,
  today,
  disabled,
  onChange,
}: {
  item: Proposal;
  state: 'open' | 'done' | 'gone';
  zone: string;
  today: string;
  disabled: boolean;
  onChange: (change: (item: Proposal) => Proposal) => void;
}) {
  const id = useId();
  const { entry, origin, chosen } = item;
  const { day, time } = placeOf(entry, zone);
  const needsFilming = minutesFor(entry) > 0;
  const filmDay = needsFilming ? entry.filmDay : null;
  const warning =
    day && day < today
      ? 'The day it goes online is over.'
      : filmDay && filmDay < today
        ? 'The filming day is over.'
        : filmDay && day && filmDay > day
          ? 'It goes online before it is filmed.'
          : '';
  const setEntry = (change: Partial<Proposal['entry']>): void =>
    onChange((current) => ({
      ...current,
      entry: { ...current.entry, ...change },
    }));

  return (
    <li className="py-4">
      <div className="flex items-start gap-3">
        <input
          id={id}
          type="checkbox"
          checked={state === 'done' || (state === 'open' && chosen)}
          disabled={disabled || state !== 'open'}
          onChange={(event) => {
            const isChosen = event.target.checked;
            onChange((current) => ({ ...current, chosen: isChosen }));
          }}
          className="mt-1 h-5 w-5 shrink-0 accent-amber"
        />
        <div className="min-w-0 flex-1">
          <label
            htmlFor={id}
            className={`block break-words font-display text-base font-semibold leading-snug ${chosen && state === 'open' ? 'text-primary' : 'text-secondary'}`}
          >
            {entry.title}
          </label>
          <p className="mt-0.5 text-sm leading-6 text-secondary">
            {[
              originLabels[origin],
              entry.platform,
              entry.status === 'filmed' ? 'already filmed' : '',
              time ? `at ${formatTime(time)}` : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          {origin === 'ai' && entry.idea ? (
            <div className="mt-1 max-w-[65ch] text-sm leading-6">
              <p className="text-primary">“{entry.idea.hook}”</p>
              <p className="mt-1 text-secondary">{entry.idea.angle}</p>
            </div>
          ) : null}
          {state === 'done' ? (
            <p className="mt-1 text-sm text-cyan">In your plan already</p>
          ) : state === 'gone' ? (
            <p className="mt-1 text-sm text-secondary">
              This was deleted from your plan.
            </p>
          ) : chosen ? (
            <div className="mt-3 grid max-w-xl grid-cols-2 gap-3 sm:grid-cols-3">
              {needsFilming ? (
                <>
                  <Field label="Film on">
                    {(control) => (
                      <DayInput
                        {...control}
                        disabled={disabled}
                        value={entry.filmDay ?? ''}
                        onChange={(filmDay) =>
                          setEntry({ filmDay: filmDay || null })
                        }
                        className={field}
                      />
                    )}
                  </Field>
                  <Field label="Minutes">
                    {(control) => (
                      <input
                        {...control}
                        type="number"
                        inputMode="numeric"
                        disabled={disabled}
                        min={entryLimits.minFilmMinutes}
                        max={entryLimits.maxFilmMinutes}
                        step={5}
                        defaultValue={minutesFor(entry)}
                        onBlur={(event) => {
                          const minutes = Math.round(
                            Number(event.target.value),
                          );
                          if (
                            minutes >= entryLimits.minFilmMinutes &&
                            minutes <= entryLimits.maxFilmMinutes
                          ) {
                            setEntry({ filmMinutes: minutes });
                          } else {
                            event.target.value = String(minutesFor(entry));
                          }
                        }}
                        className={field}
                      />
                    )}
                  </Field>
                </>
              ) : null}
              <Field label="Goes online">
                {(control) => (
                  <DayInput
                    {...control}
                    disabled={disabled}
                    required
                    value={day ?? ''}
                    onChange={(next) => setEntry(placeAt(next, time, zone))}
                    className={field}
                  />
                )}
              </Field>
            </div>
          ) : null}
          {state === 'open' && chosen && warning ? (
            <p className="mt-2 text-sm text-amber">{warning}</p>
          ) : null}
        </div>
      </div>
    </li>
  );
}
