import {
  ChevronLeft,
  ChevronRight,
  LoaderCircle,
  Plus,
  Sparkles,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';

import { useAccount } from '../../hooks/useAccount';
import { useCalendar } from '../../hooks/useCalendar';
import { useLocalStore } from '../../hooks/useLocalStore';
import { getWorkspaceId } from '../../lib/accountScope';
import { errorMessage } from '../../services/api';
import { suggestSteps } from '../../services/studioApi';
import type { PlanEntry } from '../../types/calendar';
import type { PostedVideo } from '../../types/results';
import { formatResetIn, remaining } from '../../utils/account';
import { addDays, formatDay, isDay } from '../../utils/dates';
import { markOf, nextStepsStore } from '../../utils/nextSteps';
import { resultsPath } from '../../utils/resultsPath';
import {
  reviewRequest,
  reviewWeek,
  type LineKind,
  type ReviewLine,
} from '../../utils/weeklyReview';
import { Notice } from '../Notice';
import {
  plainIconButton,
  quietButton,
  secondaryButton,
  sectionTitle,
  textLink,
} from '../styles';
import { RecordLinks } from './RecordLinks';

const sections: Array<{ title: string; kinds: LineKind[] }> = [
  { title: 'What you posted', kinds: ['posted'] },
  { title: 'What stood out', kinds: ['above', 'below', 'usual', 'little'] },
  { title: 'What to repeat', kinds: ['repeat'] },
  { title: 'What to finish measuring', kinds: ['measure', 'plan'] },
];

function Line({
  line,
  onAdd,
}: {
  line: ReviewLine;
  onAdd: (entry: PlanEntry) => void;
}) {
  const [all, setAll] = useState(false);
  const entries = line.entries ?? [];
  const visible = all ? entries : entries.slice(0, 5);
  return (
    <li className="py-3">
      <p className="max-w-[70ch] break-words text-sm leading-6 text-primary">
        {line.text}
      </p>
      <RecordLinks
        videos={line.videos}
        label={line.kind === 'measure' ? 'Add numbers to' : 'From'}
      />
      {visible.length > 0 ? (
        <ul className="mt-1 max-w-[70ch]">
          {visible.map((entry) => (
            <li key={entry.id} className="flex items-center gap-3">
              <span className="min-w-0 flex-1 break-words text-sm leading-6 text-secondary">
                {entry.title}
              </span>
              <button
                type="button"
                onClick={() => onAdd(entry)}
                aria-label={`Add "${entry.title}" to your results`}
                className={quietButton}
              >
                <Plus size={15} aria-hidden="true" />
                Add it
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {entries.length > visible.length ? (
        <button
          type="button"
          onClick={() => setAll(true)}
          className={`${quietButton} -mx-2`}
        >
          Show all {entries.length}
        </button>
      ) : null}
    </li>
  );
}

/** Next steps in the AI's words. Every one names the records it rests on. */
function NextSteps({
  week,
  lines,
  videos,
}: {
  week: string;
  lines: readonly ReviewLine[];
  videos: readonly PostedVideo[];
}) {
  const { status } = useAccount();
  const stored = useLocalStore(nextStepsStore);
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isHere = useRef(true);
  useEffect(() => {
    isHere.current = true;
    return () => {
      isHere.current = false;
    };
  }, []);

  const request = useMemo(() => reviewRequest(lines), [lines]);
  const basis = useMemo(
    () => markOf(JSON.stringify([request.findings, request.videos])),
    [request],
  );
  const left = remaining(status, 'ask');
  const steps = stored?.week === week ? stored.steps : [];
  const isOld = steps.length > 0 && stored?.basis !== basis;

  const ask = async (): Promise<void> => {
    const owner = getWorkspaceId();
    setWaiting(true);
    setError(null);
    try {
      const answer = await suggestSteps({
        findings: request.findings,
        videos: request.videos,
      });
      // Somebody else may have signed in meanwhile.
      if (getWorkspaceId() !== owner) return;
      nextStepsStore.set({
        week,
        basis,
        steps: answer.map(({ text, videos: places }) => ({
          text,
          videoIds: places.flatMap((place) => request.sources[place]?.id ?? []),
        })),
      });
    } catch (caught) {
      if (isHere.current) setError(errorMessage(caught));
    } finally {
      if (isHere.current) setWaiting(false);
    }
  };

  if (request.videos.length === 0) return null;
  return (
    <section aria-labelledby="next-steps" className="mt-8 max-w-3xl">
      <h2 id="next-steps" className={sectionTitle}>
        Next steps from AI
      </h2>
      {steps.length > 0 ? (
        <ol className="mt-2 list-decimal space-y-3 pl-5 marker:text-muted">
          {steps.map(({ text, videoIds }) => (
            <li key={text} className="pl-1">
              <p className="break-words text-sm leading-6 text-primary">
                {text}
              </p>
              <RecordLinks
                label="From"
                videos={videos.filter(({ id }) => videoIds.includes(id))}
              />
            </li>
          ))}
        </ol>
      ) : null}
      <p className="mt-2 max-w-[65ch] text-sm leading-6 text-secondary">
        {isOld
          ? 'Your records changed since these were written. '
          : steps.length > 0
            ? 'AI can be wrong. Every figure above was checked against the lines on this page. '
            : 'AI can turn the lines above into a few things to do. '}
        Asking sends those lines and what is known about the videos in them, and
        uses one of today's questions.
      </p>
      {error ? (
        <div className="mt-3">
          <Notice>{error}</Notice>
        </div>
      ) : null}
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <button
          type="button"
          disabled={waiting || left === 0}
          onClick={() => void ask()}
          className={secondaryButton}
        >
          {waiting ? (
            <LoaderCircle
              size={16}
              aria-hidden="true"
              className="animate-spin motion-reduce:animate-none"
            />
          ) : (
            <Sparkles size={16} aria-hidden="true" />
          )}
          {waiting
            ? 'Writing next steps…'
            : steps.length > 0
              ? 'Write them again'
              : 'Suggest next steps'}
        </button>
        {left !== null && left <= 5 && status ? (
          <p className="text-sm leading-6 text-secondary">
            {left === 0
              ? `New questions come in ${formatResetIn(status.resetAt)}.`
              : `${left} ${left === 1 ? 'question' : 'questions'} left today.`}
          </p>
        ) : null}
      </div>
    </section>
  );
}

interface WeekReviewProps {
  videos: readonly PostedVideo[];
  today: string;
  onAdd: (entry: PlanEntry) => void;
}

/** Seven days of posting, said by rules from the creator's own records. */
export function WeekReview({ videos, today, onAdd }: WeekReviewProps) {
  const { entries } = useCalendar();
  const [params] = useSearchParams();
  const asked = params.get('week');
  const to = isDay(asked) && asked <= today ? asked : today;
  const { from, lines } = useMemo(
    () => reviewWeek(videos, entries, to, today),
    [videos, entries, to, today],
  );
  const later = addDays(to, 7);

  return (
    <div>
      <div className="flex items-center gap-1">
        <Link
          to={resultsPath('review', { week: addDays(to, -7) })}
          replace
          aria-label="The 7 days before"
          className={`${plainIconButton} -ml-3`}
        >
          <ChevronLeft size={18} aria-hidden="true" />
        </Link>
        <p
          aria-live="polite"
          className="text-base font-semibold tabular-nums text-primary"
        >
          {to === today
            ? `Last 7 days, since ${formatDay(from)}`
            : `${formatDay(from)} to ${formatDay(to)}`}
        </p>
        {to < today ? (
          <>
            <Link
              to={resultsPath('review', later >= today ? {} : { week: later })}
              replace
              aria-label="The 7 days after"
              className={plainIconButton}
            >
              <ChevronRight size={18} aria-hidden="true" />
            </Link>
            {later < today ? (
              <Link
                to={resultsPath('review')}
                replace
                className={`${textLink} ml-1 text-sm`}
              >
                Last 7 days
              </Link>
            ) : null}
          </>
        ) : null}
      </div>

      {sections.map(({ title, kinds }) => {
        const about = lines.filter(({ kind }) => kinds.includes(kind));
        if (about.length === 0) return null;
        return (
          <section key={title} aria-label={title} className="mt-6 max-w-3xl">
            <h2 className={sectionTitle}>{title}</h2>
            <ul className="mt-1 divide-y divide-white/10">
              {about.map((line) => (
                <Line key={line.text} line={line} onAdd={onAdd} />
              ))}
            </ul>
          </section>
        );
      })}

      <NextSteps key={to} week={to} lines={lines} videos={videos} />
    </div>
  );
}
