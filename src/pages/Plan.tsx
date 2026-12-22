import {
  CalendarPlus,
  ChevronDown,
  LoaderCircle,
  PencilLine,
  Scissors,
  Table,
} from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';

import { ChoiceGroup } from '../components/ChoiceGroup';
import { Notice } from '../components/Notice';
import { NumberWarning } from '../components/NumberWarning';
import { PageHeader } from '../components/PageHeader';
import { ProfileLine } from '../components/ProfileLine';
import { ProOffer } from '../components/ProOffer';
import { Reveal } from '../components/Reveal';
import {
  accentButton,
  field,
  fieldLabel,
  primaryButton,
  quietButton,
  secondaryButton,
  sectionTitle,
  textLink,
} from '../components/styles';
import {
  effortLabels,
  exampleWeek,
  purposeLabels,
  statusLabels,
} from '../data/studio';
import { useAccount } from '../hooks/useAccount';
import { useLocalStore } from '../hooks/useLocalStore';
import { errorMessage } from '../services/api';
import { planWeek } from '../services/studioApi';
import type { CreatorProfile } from '../types/creator';
import { studioLimits } from '../types/studio';
import { formatResetIn, remaining } from '../utils/account';
import { countEvent } from '../utils/appEvents';
import { buildWeekCsv, buildWeekIcs } from '../utils/calendar';
import { formatDay, isDay, toDay } from '../utils/dates';
import { downloadTextFile } from '../utils/export';
import type { OpenCreate } from '../utils/handoff';
import {
  ideaToScript,
  scheduleWeek,
  titlesToAvoid,
  updateScheduled,
  videoStatuses,
  weekStore,
  type ScheduledVideo,
  type WeekPlan,
} from '../utils/workspace';

interface PlanProps {
  profile: CreatorProfile;
  onCreate: OpenCreate;
}

const videoCounts = Array.from(
  { length: studioLimits.maxVideos - studioLimits.minVideos + 1 },
  (_, index) => studioLimits.minVideos + index,
);

function PlannedRow({
  video,
  onWrite,
}: {
  video: ScheduledVideo;
  onWrite: () => void;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const done = video.status === 'posted';

  return (
    <li className="grid gap-x-6 gap-y-2 py-5 md:grid-cols-[7.5rem_minmax(0,1fr)]">
      <div className="flex items-center gap-3 md:block">
        <p className="text-sm font-semibold text-primary">
          {formatDay(video.day)}
        </p>
        <p className="text-xs leading-5 text-secondary">
          {purposeLabels[video.purpose]}
        </p>
      </div>
      <div className="min-w-0">
        <h3
          className={`break-words font-display text-lg font-semibold leading-snug ${
            done ? 'text-secondary' : 'text-primary'
          }`}
        >
          {video.title}
        </h3>
        <p className="mt-1 break-words text-base leading-7 text-primary">
          “{video.hook}”
        </p>
        <NumberWarning numbers={video.check_numbers} />
        {video.fill_in ? (
          <p className="mt-1.5 flex gap-2 text-sm leading-6 text-amber">
            <PencilLine
              size={15}
              aria-hidden="true"
              className="mt-1 shrink-0"
            />
            <span>
              <span className="font-semibold">You add:</span> {video.fill_in}
            </span>
          </p>
        ) : null}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <ChoiceGroup
            label={`Status of "${video.title}"`}
            labelHidden
            values={videoStatuses}
            selectedValue={video.status}
            formatValue={(status) => statusLabels[status]}
            onChange={(status) => updateScheduled(video.id, { status })}
          />
          <button type="button" onClick={onWrite} className={accentButton}>
            <Scissors size={16} aria-hidden="true" />
            Write hooks
          </button>
          <button
            type="button"
            aria-expanded={open}
            aria-controls={id}
            onClick={() => setOpen((value) => !value)}
            className={quietButton}
          >
            Details
            <ChevronDown
              size={16}
              aria-hidden="true"
              className={`transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
            />
          </button>
        </div>
        <Reveal open={open} id={id}>
          <div className="max-w-[65ch] pt-3 text-sm leading-6 text-secondary">
            <p>{video.angle}</p>
            <p className="mt-2">
              {video.format} · {effortLabels[video.effort]}
            </p>
            <ol className="mt-2 list-decimal space-y-1 pl-5 marker:text-muted">
              {video.shots.map((shot, index) => (
                <li key={`${index}-${shot}`}>{shot}</li>
              ))}
            </ol>
            <label className="mt-4 flex flex-wrap items-center gap-3 pb-1">
              Move to
              <input
                type="date"
                value={video.day}
                onChange={(event) => {
                  if (isDay(event.target.value)) {
                    updateScheduled(video.id, { day: event.target.value });
                  }
                }}
                className={`${field} !w-44`}
              />
            </label>
          </div>
        </Reveal>
      </div>
    </li>
  );
}

function Week({ plan, onCreate, profile }: PlanProps & { plan: WeekPlan }) {
  // A moved video belongs where its new day puts it.
  const videos = [...plan.videos].sort((a, b) => a.day.localeCompare(b.day));
  const posted = videos.filter(({ status }) => status === 'posted').length;

  return (
    <section aria-labelledby="week-title">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h2 id="week-title" className={sectionTitle}>
            {plan.theme || 'Your week'}
          </h2>
          <p className="mt-1 text-sm text-secondary">
            Week from {formatDay(plan.startDay)}. {posted} of {videos.length}{' '}
            posted.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              downloadTextFile(
                `hooklab-week-${plan.startDay}.ics`,
                buildWeekIcs(plan),
                'text/calendar;charset=utf-8',
              )
            }
            className={secondaryButton}
          >
            <CalendarPlus size={16} aria-hidden="true" />
            Add to calendar
          </button>
          <button
            type="button"
            onClick={() =>
              downloadTextFile(
                `hooklab-week-${plan.startDay}.csv`,
                buildWeekCsv(plan),
                'text/csv;charset=utf-8',
              )
            }
            className={secondaryButton}
          >
            <Table size={16} aria-hidden="true" />
            Spreadsheet
          </button>
        </div>
      </div>
      <ul className="mt-4 divide-y divide-white/10 border-y border-white/10">
        {videos.map((video) => (
          <PlannedRow
            key={video.id}
            video={video}
            onWrite={() =>
              onCreate({
                kind: 'write',
                script: ideaToScript(video),
                fillIn: video.fill_in,
                platform: profile.platform,
                language: profile.language,
              })
            }
          />
        ))}
      </ul>
    </section>
  );
}

function PlanForm({
  replaces,
  onPlanned,
}: {
  replaces: boolean;
  onPlanned: () => void;
}) {
  const { status } = useAccount();
  const [videos, setVideos] = useState(4);
  const [theme, setTheme] = useState('');
  const [startDay, setStartDay] = useState(() => toDay());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  const left = remaining(status, 'plan');

  const make = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (loading) return;
    setLoading(true);
    setError(null);
    try {
      const response = await planWeek(videos, theme.trim(), titlesToAvoid());
      weekStore.set(scheduleWeek(response.theme, response.videos, startDay));
      countEvent('plan_made');
      setTheme('');
      onPlanned();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setLoading(false);
    }
  };

  return (
    <form
      onSubmit={(event) => void make(event)}
      aria-busy={loading}
      className="max-w-2xl space-y-5"
    >
      <ChoiceGroup
        label="How many videos can you really make?"
        values={videoCounts}
        selectedValue={videos}
        disabled={loading}
        onChange={setVideos}
      />
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_11rem]">
        <div>
          <label htmlFor={`${id}-theme`} className={fieldLabel}>
            What's the week about?{' '}
            <span className="font-normal">(optional)</span>
          </label>
          <input
            id={`${id}-theme`}
            type="text"
            maxLength={studioLimits.focus}
            value={theme}
            disabled={loading}
            placeholder="e.g. exam week, a new product, one trip"
            onChange={(event) => setTheme(event.target.value)}
            className={field}
          />
        </div>
        <div>
          <label htmlFor={`${id}-start`} className={fieldLabel}>
            Starts on
          </label>
          <input
            id={`${id}-start`}
            type="date"
            required
            value={startDay}
            disabled={loading}
            onChange={(event) => {
              if (isDay(event.target.value)) setStartDay(event.target.value);
            }}
            className={field}
          />
        </div>
      </div>
      {error ? <Notice>{error}</Notice> : null}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <button
          type="submit"
          disabled={loading || left === 0}
          className={primaryButton}
        >
          {loading ? (
            <LoaderCircle
              size={16}
              className="animate-spin"
              aria-hidden="true"
            />
          ) : null}
          {loading ? 'Planning your week…' : 'Plan my week'}
        </button>
        <p className="text-sm text-secondary">
          {left === 0 && status
            ? `No plans left today. New ones come in ${formatResetIn(status.resetAt)}.`
            : replaces
              ? 'This replaces the week you have now.'
              : ''}
        </p>
      </div>
    </form>
  );
}

function LockedPlan() {
  return (
    <div className="grid gap-x-14 gap-y-8 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <div>
        <h2 className={sectionTitle}>An example week</h2>
        <p className="mt-1 text-sm text-secondary">
          For a budget travel creator who can make three videos.
        </p>
        <ul className="mt-4 divide-y divide-white/10 border-y border-white/10">
          {exampleWeek.map((video) => (
            <li
              key={video.title}
              className="grid gap-x-6 gap-y-1 py-4 sm:grid-cols-[6.5rem_minmax(0,1fr)]"
            >
              <p className="text-sm">
                <span className="font-semibold text-primary">{video.day}</span>
                <span className="ml-3 text-xs text-secondary sm:ml-0 sm:block sm:leading-5">
                  {purposeLabels[video.purpose]}
                </span>
              </p>
              <div>
                <p className="font-medium text-primary">{video.title}</p>
                <p className="mt-0.5 text-sm leading-6 text-secondary">
                  “{video.hook}”
                </p>
              </div>
            </li>
          ))}
        </ul>
      </div>
      <div>
        <h2 className={sectionTitle}>The weekly plan is part of Pro</h2>
        <p className="mb-5 mt-2 max-w-[50ch] text-sm leading-6 text-secondary">
          Say how many videos you can make. You get that many, each with a
          reason to exist, a first line and a shot list, spread over the week
          and ready for your calendar.
        </p>
        <ProOffer source="plan_page" />
        <p className="mt-4 text-sm text-secondary">
          Have a key?{' '}
          <Link to="/app/you#plan" className={textLink}>
            Enter it here
          </Link>
        </p>
      </div>
    </div>
  );
}

export function PlanPage({ profile, onCreate }: PlanProps) {
  const { status } = useAccount();
  const plan = useLocalStore(weekStore);
  const [planning, setPlanning] = useState(false);
  const isPro = status?.plan === 'pro';

  return (
    <div>
      <PageHeader
        title="Your week"
        action={
          isPro && plan && !planning ? (
            <button
              type="button"
              onClick={() => setPlanning(true)}
              className={secondaryButton}
            >
              Plan a new week
            </button>
          ) : null
        }
      >
        <ProfileLine profile={profile} from="/app/plan" />
      </PageHeader>
      <div className="mt-6 space-y-9">
        {isPro && (planning || !plan) ? (
          <PlanForm
            replaces={plan !== null}
            onPlanned={() => setPlanning(false)}
          />
        ) : null}
        {plan ? (
          <Week plan={plan} profile={profile} onCreate={onCreate} />
        ) : null}
        {status && !isPro ? <LockedPlan /> : null}
        {!status && !plan ? (
          <div role="status" aria-label="Loading">
            <div className="shimmer h-5 w-48 rounded bg-white/10" />
            <div className="shimmer mt-4 h-20 max-w-2xl rounded bg-white/5" />
          </div>
        ) : null}
      </div>
    </div>
  );
}
