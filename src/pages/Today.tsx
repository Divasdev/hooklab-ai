import { ChevronDown, Compass, LoaderCircle, RefreshCw } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';

import { ChoiceGroup } from '../components/ChoiceGroup';
import { IdeaCard } from '../components/IdeaCard';
import { useIdeaActions } from '../components/ideas/useIdeaActions';
import { Notice } from '../components/Notice';
import { PageHeader } from '../components/PageHeader';
import { PlannedToday } from '../components/PlannedToday';
import { ProfileLine } from '../components/ProfileLine';
import { Reveal } from '../components/Reveal';
import {
  field,
  fieldLabel,
  ideaGrid,
  primaryButton,
  quietButton,
  secondaryButton,
  textLink,
} from '../components/styles';
import { SelectField } from '../components/ui/SelectField';
import { focusExamples } from '../data/creators';
import { goalLabels } from '../data/scripts';
import { effortLabels, ideaStartFields, ideaStartLabels } from '../data/studio';
import { useAccount } from '../hooks/useAccount';
import { useLocalStore } from '../hooks/useLocalStore';
import { useResults } from '../hooks/useResults';
import { errorMessage } from '../services/api';
import { replaceIdea, suggestIdeas } from '../services/studioApi';
import type { CreatorProfile } from '../types/creator';
import { languages, platforms } from '../types/hooks';
import {
  efforts,
  ideaStarts,
  purposes,
  studioLimits,
  type IdeaRequest,
  type IdeaStart,
  type IdeaWishes,
} from '../types/studio';
import { formatResetIn, remaining } from '../utils/account';
import { countEvent } from '../utils/appEvents';
import { describeDay, toDay } from '../utils/dates';
import type { OpenCreate } from '../utils/handoff';
import { dismissIdea, swapIdea } from '../utils/ideas';
import type { OpenScript } from '../utils/scripts';
import { waitingForResult } from '../utils/results';
import { resultsPath } from '../utils/resultsPath';
import { showToast } from '../utils/toast';
import { ideasStore, titlesToAvoid, type KnownIdea } from '../utils/workspace';

interface TodayProps {
  profile: CreatorProfile;
  /** Set right after setup, so the first ideas come without another tap. */
  fetchNow: boolean;
  onFetched: () => void;
  onCreate: OpenCreate;
  onScript: OpenScript;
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

/** "Quick to make, build trust, TikTok", for what was asked besides the text. */
const describeWishes = ({
  effort,
  goal,
  platform,
  language,
}: IdeaWishes): string =>
  [effort && effortLabels[effort], goal && goalLabels[goal], platform, language]
    .filter(Boolean)
    .join(' · ');

export function Today({
  profile,
  fetchNow,
  onFetched,
  onCreate,
  onScript,
}: TodayProps) {
  const { status } = useAccount();
  const batch = useLocalStore(ideasStore);
  const actions = useIdeaActions(onCreate, onScript);
  const { saved } = actions;
  const waiting = waitingForResult(useResults().videos).length;
  const [focus, setFocus] = useState('');
  const [start, setStart] = useState<IdeaStart>('today');
  const [wishes, setWishes] = useState<Omit<IdeaWishes, 'start'>>({});
  const [choosing, setChoosing] = useState(false);
  const [needed, setNeeded] = useState('');
  const [replacing, setReplacing] = useState<ReadonlySet<string>>(new Set());
  const focusRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const focusId = useId();
  const running = useRef(false);

  const today = toDay();
  const left = remaining(status, 'ideas');
  const ideas = batch?.ideas ?? [];

  const swapsLeft = remaining(status, 'rewrite');

  const wish = (change: Omit<IdeaWishes, 'start'>): void =>
    setWishes((current) => ({ ...current, ...change }));

  const getIdeas = async (): Promise<void> => {
    if (running.current) return;
    if (start !== 'today' && focus.trim().length < 5) {
      setNeeded(ideaStartFields[start].missing);
      focusRef.current?.focus();
      return;
    }
    running.current = true;
    setLoading(true);
    setError(null);
    const about = focus.trim();
    try {
      const asked: IdeaWishes = { start, ...wishes };
      const next = await suggestIdeas(about, asked, titlesToAvoid(saved.ideas));
      const before = ideasStore.get();
      ideasStore.set({
        day: toDay(),
        focus: about,
        ideas: next,
        wishes: asked,
      });
      countEvent('ideas_made');
      if (before && before.ideas.length > 0) {
        showToast('New ideas are here.', {
          action: {
            label: 'Show the last ones',
            run: () => ideasStore.set(before),
          },
        });
      }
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

  /** One new idea in this one's place. The others stay as they are. */
  const replace = async (
    idea: KnownIdea,
    how: IdeaRequest['how'],
  ): Promise<void> => {
    if (!batch || replacing.has(idea.id)) return;
    setReplacing((ids) => new Set(ids).add(idea.id));
    try {
      const next = await replaceIdea(
        idea,
        how,
        batch,
        titlesToAvoid(saved.ideas),
      );
      if (swapIdea(idea.id, next)) {
        showToast('That idea was replaced.', {
          action: { label: 'Undo', run: () => swapIdea(next.id, idea) },
        });
      } else {
        // Its place is gone, but it was asked for and has been written.
        showToast(`One more idea: ${next.title}`, {
          action: { label: 'Save it', run: () => void saved.save(next) },
        });
      }
    } catch (caught) {
      showToast(errorMessage(caught), { tone: 'problem' });
    } finally {
      setReplacing((ids) => {
        const rest = new Set(ids);
        rest.delete(idea.id);
        return rest;
      });
    }
  };

  const dismiss = (idea: KnownIdea): void => {
    const undo = dismissIdea(idea);
    showToast("You won't see that one again.", {
      action: { label: 'Undo', run: undo },
    });
  };

  const chosen = describeWishes(wishes);
  const startField = start === 'today' ? null : ideaStartFields[start];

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
        <div className="mb-4">
          <ChoiceGroup
            label="Start from"
            values={ideaStarts}
            selectedValue={start}
            disabled={loading}
            formatValue={(value) => ideaStartLabels[value]}
            onChange={(value) => {
              setStart(value);
              setNeeded('');
            }}
          />
        </div>
        <label htmlFor={focusId} className={fieldLabel}>
          {startField ? (
            startField.label
          ) : (
            <>
              Anything happening today?{' '}
              <span className="font-normal">(optional)</span>
            </>
          )}
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            ref={focusRef}
            id={focusId}
            type="text"
            aria-invalid={needed ? true : undefined}
            aria-describedby={needed ? `${focusId}-needed` : undefined}
            value={focus}
            maxLength={studioLimits.focus}
            disabled={loading}
            placeholder={startField?.example ?? focusExamples[profile.type]}
            onChange={(event) => {
              setFocus(event.target.value);
              setNeeded('');
            }}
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
        {needed ? (
          <p
            id={`${focusId}-needed`}
            role="alert"
            className="mt-1.5 text-sm text-amber"
          >
            {needed}
          </p>
        ) : null}
        <button
          type="button"
          aria-expanded={choosing}
          aria-controls={`${focusId}-wishes`}
          onClick={() => setChoosing((open) => !open)}
          className={`${quietButton} -mx-2 mt-1 text-left`}
        >
          {chosen || 'Effort, goal and platform'}
          <ChevronDown
            size={16}
            aria-hidden="true"
            className={`shrink-0 transition-transform duration-200 ${choosing ? 'rotate-180' : ''}`}
          />
        </button>
        <Reveal open={choosing} id={`${focusId}-wishes`}>
          <div className="grid grid-cols-2 gap-4 px-0.5 pb-3 pt-1 md:grid-cols-4">
            <SelectField
              label="Effort"
              value={wishes.effort ?? ''}
              options={efforts}
              formatValue={(value) => effortLabels[value]}
              emptyLabel="Any"
              onChange={(effort) => wish({ effort: effort || undefined })}
            />
            <SelectField
              label="Goal"
              value={wishes.goal ?? ''}
              options={purposes}
              formatValue={(value) => goalLabels[value]}
              emptyLabel="Any"
              onChange={(goal) => wish({ goal: goal || undefined })}
            />
            <SelectField
              label="Platform"
              value={wishes.platform ?? ''}
              options={platforms}
              emptyLabel="My usual one"
              onChange={(platform) => wish({ platform: platform || undefined })}
            />
            <SelectField
              label="Language"
              value={wishes.language ?? ''}
              options={languages}
              emptyLabel="My usual one"
              onChange={(language) => wish({ language: language || undefined })}
            />
          </div>
        </Reveal>
        <p className="text-sm leading-6 text-secondary">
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
          )}{' '}
          <button
            type="button"
            onClick={actions.startOwn}
            className={`${textLink} -my-3 min-h-11`}
          >
            Write down your own
          </button>
        </p>
      </form>

      <PlannedToday onCreate={onCreate} onScript={onScript} />

      {waiting > 0 ? (
        <p className="mt-6 text-sm leading-6 text-secondary">
          {waiting === 1
            ? 'A video you posted has no result yet.'
            : `${waiting} videos you posted have no result yet.`}{' '}
          <Link to={resultsPath('videos')} className={textLink}>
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
              <p className="mb-3 text-sm leading-6 text-secondary">
                {[
                  batch.day !== today
                    ? `These are from ${describeDay(batch.day, today)}.`
                    : '',
                  batch.focus ? `For: ${batch.focus}` : '',
                  batch.wishes.start === 'series'
                    ? '(in the order to post them)'
                    : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              </p>
            ) : null}
            <div className={ideaGrid}>
              {ideas.map((idea) => (
                <IdeaCard
                  key={idea.id}
                  idea={idea}
                  saved={saved.find(idea) !== undefined}
                  project={actions.projectOf(idea)}
                  isReplacing={replacing.has(idea.id)}
                  menu={[
                    ...(swapsLeft === 0
                      ? []
                      : [
                          {
                            label: 'Another idea instead',
                            Icon: RefreshCw,
                            onSelect: () => void replace(idea, 'another'),
                          },
                          {
                            label: 'Another angle on this',
                            Icon: Compass,
                            onSelect: () => void replace(idea, 'angle'),
                          },
                        ]),
                    ...actions.menu(idea),
                  ]}
                  onSave={() => actions.toggleSaved(idea)}
                  onDismiss={() => dismiss(idea)}
                  onWrite={() => actions.writeHooks(idea)}
                  onScript={() => actions.writeScript(idea)}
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
      {actions.dialogs}
    </div>
  );
}
