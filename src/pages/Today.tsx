import { LoaderCircle, Scissors } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';

import { IdeaCard } from '../components/IdeaCard';
import { Notice } from '../components/Notice';
import { PageHeader } from '../components/PageHeader';
import { ProfileLine } from '../components/ProfileLine';
import {
  field,
  fieldLabel,
  ideaGrid,
  primaryButton,
  secondaryButton,
  textLink,
} from '../components/styles';
import { focusExamples } from '../data/creators';
import { useAccount } from '../hooks/useAccount';
import { useLocalStore } from '../hooks/useLocalStore';
import { errorMessage } from '../services/api';
import { suggestIdeas } from '../services/studioApi';
import type { CreatorProfile } from '../types/creator';
import { studioLimits, type VideoIdea } from '../types/studio';
import { formatResetIn, remaining } from '../utils/account';
import { countEvent } from '../utils/appEvents';
import { describeDay, toDay } from '../utils/dates';
import type { OpenCreate } from '../utils/handoff';
import {
  dismissIdea,
  ideasStore,
  ideaToScript,
  resultsStore,
  savedIdeasStore,
  titlesToAvoid,
  toggleSavedIdea,
  waitingForResult,
  weekStore,
} from '../utils/workspace';

interface TodayProps {
  profile: CreatorProfile;
  /** Set right after setup, so the first ideas come without another tap. */
  fetchNow: boolean;
  onFetched: () => void;
  onCreate: OpenCreate;
}

function IdeaSkeleton() {
  const bar = 'shimmer rounded bg-white/10';
  return (
    <div
      aria-hidden="true"
      className="rounded-lg border border-white/10 bg-surface p-5"
    >
      <div className={`${bar} h-3 w-28`} />
      <div className={`${bar} mt-3 h-5 w-11/12`} />
      <div className={`${bar} mt-2 h-5 w-2/3`} />
      <div className={`${bar} mt-4 h-3.5 w-full`} />
      <div className={`${bar} mt-2 h-3.5 w-10/12`} />
      <div className={`${bar} mt-8 h-4 w-full`} />
      <div className={`${bar} mt-2 h-4 w-3/4`} />
      <div className={`${bar} mt-12 h-11 w-36`} />
    </div>
  );
}

export function Today({ profile, fetchNow, onFetched, onCreate }: TodayProps) {
  const { status } = useAccount();
  const batch = useLocalStore(ideasStore);
  const saved = useLocalStore(savedIdeasStore);
  const waiting = waitingForResult(useLocalStore(resultsStore)).length;
  const week = useLocalStore(weekStore);
  const [focus, setFocus] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const focusId = useId();
  const running = useRef(false);

  const today = toDay();
  const planned = week?.videos.filter(
    (video) => video.day === today && video.status !== 'posted',
  );
  const left = remaining(status, 'ideas');
  const ideas = batch?.ideas ?? [];

  const getIdeas = async (): Promise<void> => {
    if (running.current) return;
    running.current = true;
    setLoading(true);
    setError(null);
    const about = focus.trim();
    try {
      const response = await suggestIdeas(about, titlesToAvoid());
      ideasStore.set({ day: toDay(), focus: about, ideas: response.ideas });
      countEvent('ideas_made');
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      running.current = false;
      setLoading(false);
    }
  };

  const getIdeasRef = useRef(getIdeas);
  getIdeasRef.current = getIdeas;
  useEffect(() => {
    if (!fetchNow) return;
    onFetched();
    void getIdeasRef.current();
  }, [fetchNow, onFetched]);

  const write = (idea: VideoIdea): void =>
    onCreate({
      kind: 'write',
      script: ideaToScript(idea),
      fillIn: idea.fill_in,
      platform: profile.platform,
      language: profile.language,
    });

  return (
    <div>
      <PageHeader title="What to film today">
        <ProfileLine profile={profile} from="/app" />
      </PageHeader>

      <form
        className="mt-5 max-w-3xl"
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          void getIdeas();
        }}
      >
        <label htmlFor={focusId} className={fieldLabel}>
          Anything happening today?{' '}
          <span className="font-normal">(optional)</span>
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id={focusId}
            type="text"
            value={focus}
            maxLength={studioLimits.focus}
            disabled={loading}
            placeholder={focusExamples[profile.type]}
            onChange={(event) => setFocus(event.target.value)}
            className={field}
          />
          <button
            type="submit"
            disabled={loading || left === 0}
            className={`${primaryButton} shrink-0`}
          >
            {loading ? (
              <LoaderCircle
                size={16}
                className="animate-spin"
                aria-hidden="true"
              />
            ) : null}
            {loading
              ? 'Finding ideas…'
              : ideas.length > 0
                ? 'New ideas'
                : 'Get ideas'}
          </button>
        </div>
        <p className="mt-2 text-xs leading-5 text-secondary">
          {left === 0 && status ? (
            <>
              No idea sets left today. New ones come in{' '}
              {formatResetIn(status.resetAt)}.
              {status.plan === 'free' ? (
                <>
                  {' '}
                  <Link to="/app/you#plan" className={textLink}>
                    See Pro limits
                  </Link>
                </>
              ) : null}
            </>
          ) : left === null ? (
            'You get 6 ideas each time.'
          ) : (
            `You get 6 ideas each time. ${left} more ${left === 1 ? 'set' : 'sets'} today.`
          )}
        </p>
      </form>

      {planned?.map((video) => (
        <div
          key={video.id}
          className="mt-6 flex max-w-3xl flex-wrap items-center gap-x-5 gap-y-3 rounded-lg bg-surface-elevated px-4 py-3.5"
        >
          <p className="min-w-0 flex-1 basis-60 text-sm leading-6 text-secondary">
            In your plan for today{video.status === 'filmed' ? ', filmed' : ''}
            <span className="block text-base font-medium text-primary">
              {video.title}
            </span>
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => write(video)}
              className={secondaryButton}
            >
              <Scissors size={16} aria-hidden="true" />
              Write hooks
            </button>
            <Link to="/app/plan" className={secondaryButton}>
              Open plan
            </Link>
          </div>
        </div>
      ))}

      {waiting > 0 ? (
        <p className="mt-6 text-sm leading-6 text-secondary">
          {waiting === 1
            ? 'A hook you posted has no result yet.'
            : `${waiting} hooks you posted have no result yet.`}{' '}
          <Link to="/app/library?tab=results" className={textLink}>
            Say how {waiting === 1 ? 'it' : 'they'} did
          </Link>
        </p>
      ) : null}

      <section
        className="mt-7"
        aria-label="Ideas"
        aria-live="polite"
        aria-busy={loading}
      >
        {error ? (
          <div className="mb-5 max-w-3xl">
            <Notice
              action={
                left === 0 ? null : (
                  <button
                    type="button"
                    onClick={() => void getIdeas()}
                    className={secondaryButton}
                  >
                    Try again
                  </button>
                )
              }
            >
              {error}
            </Notice>
          </div>
        ) : null}

        {loading ? (
          <div className={ideaGrid}>
            {Array.from({ length: studioLimits.ideas }, (_, index) => (
              <IdeaSkeleton key={index} />
            ))}
          </div>
        ) : batch && ideas.length > 0 ? (
          <>
            {batch.day !== today || batch.focus ? (
              <p className="mb-3 text-sm text-secondary">
                {batch.day !== today
                  ? `These are from ${describeDay(batch.day, today)}.`
                  : ''}
                {batch.focus ? ` For: ${batch.focus}` : ''}
              </p>
            ) : null}
            <div className={ideaGrid}>
              {ideas.map((idea) => (
                <IdeaCard
                  key={idea.title}
                  idea={idea}
                  saved={saved.some(({ title }) => title === idea.title)}
                  onSave={() => toggleSavedIdea(idea)}
                  onDismiss={() => dismissIdea(idea)}
                  onWrite={() => write(idea)}
                />
              ))}
            </div>
          </>
        ) : error ? null : (
          <p className="max-w-[55ch] text-sm leading-6 text-secondary">
            {batch
              ? 'You passed on all of those. Get a new set; the same ones won’t come back.'
              : 'Tap “Get ideas” for six videos you could film this week, each with a first line and a shot list.'}
          </p>
        )}
      </section>
    </div>
  );
}
