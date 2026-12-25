import { ChevronDown, ExternalLink, Pencil, Plus, Trash2 } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

import { entryPath, projectPath, scriptsPath } from '../../config/routes';
import { metricLabels, verdictLabels } from '../../data/results';
import { goalLabels } from '../../data/scripts';
import { useAccountId } from '../../hooks/useAccountData';
import { useCalendar } from '../../hooks/useCalendar';
import { useProjects } from '../../hooks/useProjects';
import type { Results } from '../../hooks/useResults';
import { useScripts } from '../../hooks/useScripts';
import {
  metrics,
  verdicts,
  type DayNumbers,
  type PostedVideo,
} from '../../types/results';
import { describeDay, formatDay } from '../../utils/dates';
import {
  ageOf,
  ageRanges,
  clearlyAbove,
  clearlyBelow,
  compareViews,
  enough,
  formatTimes,
} from '../../utils/insights';
import {
  formatCount,
  formatMetric,
  plural,
  readableStyle,
} from '../../utils/results';
import { missingAges } from '../../utils/weeklyReview';
import { ChoiceGroup } from '../ChoiceGroup';
import {
  plainIconButton,
  quietButton,
  secondaryButton,
  textLink,
} from '../styles';
import { NumbersForm } from './NumbersForm';

interface VideoRowProps {
  video: PostedVideo;
  results: Results;
  today: string;
  isOpen: boolean;
  /** Came here from a link, so it has to be brought into view. */
  isWanted: boolean;
  onToggle: () => void;
  onChange: () => void;
}

/** "1 times your usual" is no way to say that a video did as always. */
const nextToUsual = (times: number): string =>
  times > clearlyBelow && times < clearlyAbove
    ? 'about your usual'
    : `${formatTimes(times)} your usual`;

/** "12,300 views · 2.1 times your usual", or what is known instead. */
const summaryOf = (
  video: PostedVideo,
  videos: readonly PostedVideo[],
): string => {
  const latest = [...video.numbers]
    .reverse()
    .find(({ views }) => views !== null);
  const comparison = compareViews(video, videos);
  return [
    latest?.views != null ? plural(latest.views, 'view') : '',
    comparison ? nextToUsual(comparison.times) : '',
    video.verdict ? verdictLabels[video.verdict] : '',
    video.numbers.length === 0 && !video.verdict ? 'No numbers yet' : '',
  ]
    .filter(Boolean)
    .join(' · ');
};

function Comparison({
  video,
  videos,
}: {
  video: PostedVideo;
  videos: readonly PostedVideo[];
}) {
  const comparison = compareViews(video, videos);
  if (!comparison) {
    return video.numbers.some(({ views }) => views !== null) ? (
      <p className="max-w-[65ch] text-sm leading-6 text-secondary">
        Too little to compare it with. That takes {enough} other{' '}
        {video.platform} videos with views from about the same number of days
        after posting.
      </p>
    ) : null;
  }
  const { days, views, usual, others, times } = comparison;
  return (
    <p className="max-w-[65ch] text-sm leading-6 text-secondary">
      {plural(views, 'view')} {plural(days, 'day')} after posting is{' '}
      <span className="font-semibold text-primary">{nextToUsual(times)}</span>.
      Usual is {formatCount(usual)}: the middle one of your{' '}
      {formatCount(others)} other {video.platform} videos at about that age.
    </p>
  );
}

function DayRow({
  video,
  numbers,
  onEdit,
  onDelete,
}: {
  video: PostedVideo;
  numbers: DayNumbers;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const day = formatDay(numbers.day);
  return (
    <li className="flex flex-wrap items-start gap-x-4 gap-y-1 py-2">
      <p className="w-40 shrink-0 pt-2.5 text-sm leading-6 text-secondary">
        <span className="text-primary">{day}</span>
        <br />
        {plural(ageOf(video, numbers.day), 'day')} after posting
        {numbers.source === 'file' ? ', from a file' : ''}
      </p>
      <dl className="flex min-w-0 flex-1 basis-56 flex-wrap gap-x-5 gap-y-1 pt-2.5 text-sm leading-6">
        {metrics.flatMap((metric) => {
          const value = numbers[metric];
          return value === null
            ? []
            : [
                <div key={metric} className="flex gap-1.5">
                  <dt className="text-secondary">{metricLabels[metric]}</dt>
                  <dd className="tabular-nums text-primary">
                    {formatMetric(metric, value)}
                  </dd>
                </div>,
              ];
        })}
      </dl>
      <div className="flex">
        <button
          type="button"
          onClick={onEdit}
          aria-label={`Correct the numbers of ${day}`}
          title="Correct"
          className={plainIconButton}
        >
          <Pencil size={15} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onDelete}
          aria-label={`Delete the numbers of ${day}`}
          title="Delete"
          className={plainIconButton}
        >
          <Trash2 size={15} aria-hidden="true" />
        </button>
      </div>
    </li>
  );
}

/** Where it came from. A link only when that is still there. */
function Origin({ video }: { video: PostedVideo }) {
  const hasAccount = useAccountId() !== '';
  const project = useProjects().data?.find(({ id }) => id === video.projectId);
  const script = useScripts().data?.find(({ id }) => id === video.scriptId);
  const entry = useCalendar().entries.find(({ id }) => id === video.entryId);
  const links = [
    project && {
      label: `Project: ${project.title}`,
      to: projectPath(project.id),
    },
    script && {
      label: `Script: ${script.title}`,
      to: scriptsPath(hasAccount, script.id),
    },
    entry && { label: 'In your plan', to: entryPath(entry.id) },
  ].filter((link) => link !== undefined);
  const facts = [
    video.framework && `${readableStyle(video.framework)} opening`,
    video.purpose && `for: ${goalLabels[video.purpose].toLowerCase()}`,
    video.seconds && `${formatCount(video.seconds)} seconds`,
  ].filter(Boolean);
  return (
    <div className="space-y-1 text-sm leading-6 text-secondary">
      {video.hook && video.hook !== video.title ? (
        <p className="max-w-[65ch] break-words">
          First line: <span className="text-primary">“{video.hook}”</span>
        </p>
      ) : null}
      {facts.length > 0 ? <p>{facts.join(' · ')}</p> : null}
      {links.length > 0 || video.url ? (
        <p className="flex flex-wrap gap-x-5 gap-y-1">
          {video.url ? (
            <a
              href={video.url}
              target="_blank"
              rel="noopener noreferrer"
              className={`${textLink} inline-flex items-center gap-1.5`}
            >
              Watch it
              <ExternalLink size={14} aria-hidden="true" />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          ) : null}
          {links.map(({ label, to }) => (
            <Link key={to} to={to} className={`${textLink} break-words`}>
              {label}
            </Link>
          ))}
        </p>
      ) : null}
    </div>
  );
}

/** One posted video: how it did in a line, and everything else when opened. */
export function VideoRow({
  video,
  results,
  today,
  isOpen,
  isWanted,
  onToggle,
  onChange,
}: VideoRowProps) {
  const { apply, applyWithUndo, videos } = results;
  /** Adding numbers, or the day whose numbers are corrected. */
  const [form, setForm] = useState<{ day?: string } | null>(null);
  const ref = useRef<HTMLLIElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const missing = missingAges(video, today).at(-1);

  useEffect(() => {
    if (!isWanted) return;
    ref.current?.scrollIntoView({ block: 'start' });
    buttonRef.current?.focus({ preventScroll: true });
  }, [isWanted]);

  return (
    <li ref={ref} className="scroll-mt-20">
      <h3>
        <button
          ref={buttonRef}
          type="button"
          aria-expanded={isOpen}
          aria-controls={panelId}
          onClick={onToggle}
          className="flex w-full items-start gap-3 rounded-md py-3.5 text-left transition-colors hover:bg-white/[0.03] focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber"
        >
          <span className="grid min-w-0 flex-1 gap-x-6 gap-y-0.5 lg:grid-cols-[minmax(0,1fr)_18rem]">
            <span className="min-w-0">
              <span className="block break-words text-base font-medium leading-7 text-primary">
                {video.title}
              </span>
              <span className="block text-sm leading-6 text-secondary">
                {video.platform} · posted {describeDay(video.day, today)}
              </span>
            </span>
            <span className="text-sm leading-6 text-primary lg:pt-0.5 lg:text-right">
              {summaryOf(video, videos)}
            </span>
          </span>
          <ChevronDown
            size={18}
            aria-hidden="true"
            className={`mt-1.5 shrink-0 text-secondary transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
          />
        </button>
      </h3>

      {isOpen ? (
        <div id={panelId} className="space-y-5 pb-6 pt-1">
          <Origin video={video} />
          <Comparison video={video} videos={videos} />

          <ChoiceGroup
            label="How did it do?"
            values={verdicts}
            selectedValue={video.verdict ?? undefined}
            formatValue={(verdict) => verdictLabels[verdict]}
            onChange={(verdict) =>
              void apply({
                edit: [
                  {
                    id: video.id,
                    fields: {
                      verdict: verdict === video.verdict ? null : verdict,
                    },
                  },
                ],
              })
            }
          />

          <div>
            {video.numbers.length > 0 ? (
              <>
                <h4 className="text-sm font-medium text-secondary">Numbers</h4>
                <ul className="mt-1 max-w-4xl divide-y divide-white/10 border-y border-white/10">
                  {[...video.numbers].reverse().map((numbers) =>
                    form?.day === numbers.day ? (
                      <li key={numbers.day} className="py-4">
                        <NumbersForm
                          video={video}
                          day={numbers.day}
                          today={today}
                          onSave={(change) =>
                            applyWithUndo(change, 'Numbers corrected.')
                          }
                          onClose={() => setForm(null)}
                        />
                      </li>
                    ) : (
                      <DayRow
                        key={numbers.day}
                        video={video}
                        numbers={numbers}
                        onEdit={() => setForm({ day: numbers.day })}
                        onDelete={() =>
                          void applyWithUndo(
                            {
                              dropNumbers: [
                                { videoId: video.id, day: numbers.day },
                              ],
                            },
                            `Numbers of ${formatDay(numbers.day)} deleted.`,
                          )
                        }
                      />
                    ),
                  )}
                </ul>
              </>
            ) : null}
            {form && !form.day ? (
              <div className="mt-4">
                <NumbersForm
                  video={video}
                  today={today}
                  onSave={(change) => applyWithUndo(change, 'Numbers saved.')}
                  onClose={() => setForm(null)}
                />
              </div>
            ) : (
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                <button
                  type="button"
                  onClick={() => setForm({})}
                  className={secondaryButton}
                >
                  <Plus size={16} aria-hidden="true" />
                  Add numbers
                </button>
                {missing && missing !== 'older' ? (
                  <p className="text-sm leading-6 text-secondary">
                    Now is a good moment: about {ageRanges[missing].old} after
                    posting.
                  </p>
                ) : null}
              </div>
            )}
          </div>

          <div className="-mx-2 flex flex-wrap gap-x-3">
            <button type="button" onClick={onChange} className={quietButton}>
              <Pencil size={15} aria-hidden="true" />
              Change details
            </button>
            <button
              type="button"
              onClick={() =>
                void applyWithUndo(
                  { remove: [video.id] },
                  `"${video.title}" was deleted.`,
                )
              }
              className={`${quietButton} hover:!text-red`}
            >
              <Trash2 size={15} aria-hidden="true" />
              Delete
            </button>
          </div>
        </div>
      ) : null}
    </li>
  );
}
