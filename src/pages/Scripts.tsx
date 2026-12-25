import { ArrowLeft, Captions, Plus } from 'lucide-react';
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';

import { Notice } from '../components/Notice';
import { PageHeader } from '../components/PageHeader';
import { NewTranscript } from '../components/posts/NewTranscript';
import { TranscriptList } from '../components/posts/TranscriptList';
import { ScriptDesk } from '../components/scripts/ScriptDesk';
import { ScriptList } from '../components/scripts/ScriptList';
import { ScriptReader } from '../components/scripts/ScriptReader';
import { ScriptSetupForm } from '../components/scripts/ScriptSetupForm';
import type { ScriptStep } from '../components/scripts/ScriptSteps';
import {
  primaryButton,
  quietButton,
  secondaryButton,
  textLink,
} from '../components/styles';
import { OtherWorkspace } from '../components/team/OtherWorkspace';
import { Skeleton, SkeletonRows } from '../components/ui/Skeleton';
import { scriptsPath, transcriptPath } from '../config/routes';
import { useAccountId, useTeamId } from '../hooks/useAccountData';
import { useCalendar } from '../hooks/useCalendar';
import { useLocalStore } from '../hooks/useLocalStore';
import { useTranscripts } from '../hooks/usePosts';
import { useScript, useScriptActions, useScripts } from '../hooks/useScripts';
import { useCan } from '../hooks/useTeams';
import { getWorkspaceId } from '../lib/accountScope';
import { errorMessage, HookLabApiError } from '../services/api';
import { CloudError, cloudMessage } from '../services/cloud';
import { writeScript } from '../services/scriptApi';
import type { Scene } from '../types/scripts';
import { trackEvent } from '../utils/analytics';
import { sceneFromDraft } from '../utils/scripts';
import {
  finishSetup,
  scriptFromSetup,
  setupFromSeed,
  setupStore,
  startSetup,
  type ScriptSetup,
} from '../utils/scriptSetup';
import { showToast } from '../utils/toast';

/** "new", a script's id, or the list. */
const readPlace = (search: string): string => {
  const params = new URLSearchParams(search);
  return params.has('new') ? 'new' : (params.get('script') ?? '');
};

/** "new", a transcript's id, or nothing. */
const readTranscript = (search: string): string =>
  readPlace(search)
    ? ''
    : (new URLSearchParams(search).get('transcript') ?? '');

/** A script is written, or with this in the address, filmed or posted. */
const readStep = (search: string): ScriptStep => {
  const view = new URLSearchParams(search).get('view');
  return view === 'film' || view === 'post' ? view : 'write';
};

const TranscriptWorkspace = lazy(
  () => import('../components/posts/TranscriptWorkspace'),
);

/** What the reply was written from, to notice settings changed since. */
const settingsKey = ({ platform, language, seconds, brief }: ScriptSetup) =>
  JSON.stringify([platform, language, seconds, brief]);

function OpenScript({
  id,
  step,
  active,
  listPath,
  onOpen,
}: {
  id: string;
  step: ScriptStep;
  active: boolean;
  listPath: string;
  onOpen: (id: string) => void;
}) {
  const navigate = useNavigate();
  const { data, error, isFetching, refetch } = useScript(id);
  const teamId = useTeamId();
  const canWrite = useCan()('work.write');

  if (data && (data.teamId ?? null) !== teamId) {
    return active ? (
      <OtherWorkspace
        teamId={data.teamId ?? null}
        to={`${scriptsPath(true, id)}${step === 'write' ? '' : `&view=${step}`}`}
      />
    ) : null;
  }
  if (data && !canWrite) return <ScriptReader script={data} active={active} />;
  if (data) {
    return (
      <ScriptDesk
        stored={data}
        step={step}
        active={active}
        onOpen={onOpen}
        onDeleted={() => void navigate(listPath, { replace: true })}
      />
    );
  }
  if (!error) {
    return (
      <div role="status">
        <span className="sr-only">Loading the script</span>
        <Skeleton className="h-8 w-72 max-w-full" />
        <Skeleton className="mt-3 h-4 w-52" />
        <Skeleton className="mt-10 h-24 w-full max-w-2xl" />
      </div>
    );
  }
  const isMissing = error instanceof CloudError && error.problem === 'missing';
  return (
    <div>
      <Link to={listPath} className={`${quietButton} -mx-2 -mt-2 mb-1`}>
        <ArrowLeft size={16} aria-hidden="true" />
        Scripts
      </Link>
      <h1 className="mb-4 font-display text-[1.75rem] font-semibold leading-tight text-primary">
        {isMissing ? 'Script not found' : 'Script'}
      </h1>
      {isMissing ? (
        <>
          <p className="max-w-[60ch] text-sm leading-6 text-secondary">
            It may have been deleted, or it is kept somewhere else: a guest's
            scripts stay in the browser they were written in.
          </p>
          <Link to={listPath} className={`${secondaryButton} mt-4`}>
            See your scripts
          </Link>
        </>
      ) : (
        <Notice
          action={
            <button
              type="button"
              disabled={isFetching}
              onClick={() => void refetch()}
              className={quietButton}
            >
              {isFetching ? 'Trying…' : 'Try again'}
            </button>
          }
        >
          {cloudMessage(error)}
        </Notice>
      )}
    </div>
  );
}

/**
 * Script Studio: the list, a new script, or one script. It stays mounted while
 * another page is showing, so a script being written still arrives.
 */
export default function Scripts({ active }: { active: boolean }) {
  const { search } = useLocation();
  const navigate = useNavigate();
  const hasAccount = useAccountId() !== '';
  const setup = useLocalStore(setupStore);
  const scripts = useScripts();
  const transcripts = useTranscripts();
  const calendar = useCalendar();
  const canWrite = useCan()('work.write');
  const { create } = useScriptActions();
  // While hidden, the address belongs to another page.
  const [place, setPlace] = useState(() => readPlace(search));
  if (active && readPlace(search) !== place) setPlace(readPlace(search));
  const [step, setStep] = useState(() => readStep(search));
  if (active && readStep(search) !== step) setStep(readStep(search));
  const [transcript, setTranscript] = useState(() => readTranscript(search));
  if (active && readTranscript(search) !== transcript) {
    setTranscript(readTranscript(search));
  }
  const [writingFor, setWritingFor] = useState<string | null>(null);
  const [error, setError] = useState<{ id: string; message: string } | null>(
    null,
  );
  /** A reply that couldn't be stored yet, so trying again costs nothing. */
  const written = useRef<{
    key: string;
    reply: { title: string; scenes: Scene[] };
  } | null>(null);
  const alive = useRef(true);
  const showing = useRef('');
  showing.current = active && !transcript ? place : 'elsewhere';
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const listPath = scriptsPath(hasAccount);
  const isNew = canWrite && place === 'new';
  const isFirst =
    canWrite &&
    place === '' &&
    !transcript &&
    scripts.data?.length === 0 &&
    !transcripts.isPending &&
    !transcripts.data?.length;
  const showsSetup = isNew || isFirst;

  // The form always has something to change, also when opened by its address.
  useEffect(() => {
    if (active && showsSetup && !setup) setupStore.set(setupFromSeed());
  }, [active, showsSetup, setup]);

  const open = useCallback(
    (id: string): void => void navigate(scriptsPath(hasAccount, id)),
    [navigate, hasAccount],
  );

  /** The planned video this was started from now has its script. */
  const linkEntry = (entryId: string, scriptId: string): void =>
    void calendar
      .apply([], [{ id: entryId, change: { scriptId } }])
      .catch((problem: unknown) => {
        // Taken out of the plan meanwhile: then there is nothing to link.
        if (problem instanceof CloudError && problem.problem === 'missing') {
          return;
        }
        showToast("The plan doesn't show this script yet.", {
          tone: 'problem',
          action: {
            label: 'Try again',
            run: () => linkEntry(entryId, scriptId),
          },
        });
      });

  const store = async (
    from: ScriptSetup,
    reply?: { title: string; scenes: Scene[] },
  ): Promise<void> => {
    const script = await create.mutateAsync(scriptFromSetup(from, reply));
    written.current = null;
    finishSetup(from.clientId);
    if (from.entryId) linkEntry(from.entryId, script.id);
    // The creator may be somewhere else by now; they are told, not moved.
    const isHere =
      alive.current && (showing.current === 'new' || showing.current === '');
    if (isHere) {
      void navigate(scriptsPath(hasAccount, script.id), { replace: isNew });
    } else {
      showToast(`“${script.title}” is written.`, {
        action: { label: 'Open', run: () => open(script.id) },
      });
    }
  };

  const write = async (): Promise<void> => {
    const from = setupStore.get();
    if (!from || writingFor) return;
    const owner = getWorkspaceId();
    const key = settingsKey(from);
    setWritingFor(from.clientId);
    setError(null);
    try {
      if (written.current?.key !== key) {
        const { title, scenes } = await writeScript(from);
        // Someone else uses the app now, and this was never theirs.
        if (getWorkspaceId() !== owner) return;
        written.current = {
          key,
          reply: {
            title,
            scenes: scenes.map((draft) => sceneFromDraft(draft)),
          },
        };
        trackEvent('script_written', {
          platform: from.platform,
          language: from.language,
          seconds: from.seconds,
        });
      }
      await store(from, written.current.reply);
    } catch (caught) {
      if (getWorkspaceId() !== owner) return;
      const message =
        caught instanceof HookLabApiError
          ? errorMessage(caught)
          : written.current?.key === key
            ? `The script is written but couldn't be saved. ${cloudMessage(caught)} Trying again doesn't use up another one.`
            : cloudMessage(caught);
      setError({ id: from.clientId, message });
      if (showing.current === 'elsewhere') {
        showToast("The script couldn't be written.", { tone: 'problem' });
      }
    } finally {
      setWritingFor(null);
    }
  };

  const writeMyself = async (): Promise<void> => {
    const from = setupStore.get();
    if (!from || create.isPending) return;
    setError(null);
    try {
      await store(from);
    } catch (caught) {
      setError({ id: from.clientId, message: cloudMessage(caught) });
    }
  };

  const startNew = (): void => {
    // An unfinished one is what someone pressing "New" most likely wants back.
    if (!setupStore.get()) startSetup();
    void navigate(`${listPath}?new=1`);
  };

  if (transcript && canWrite) {
    return transcript === 'new' ? (
      <NewTranscript active={active} />
    ) : (
      <Suspense fallback={<SkeletonRows label="Loading" />}>
        <TranscriptWorkspace key={transcript} id={transcript} active={active} />
      </Suspense>
    );
  }

  if (place && place !== 'new') {
    return (
      <OpenScript
        key={place}
        id={place}
        step={step}
        active={active}
        listPath={listPath}
        onOpen={open}
      />
    );
  }

  if (showsSetup) {
    return (
      <div>
        {isNew && (scripts.data?.length ?? 0) > 0 ? (
          <Link to={listPath} className={`${quietButton} -mx-2 -mt-2 mb-1`}>
            <ArrowLeft size={16} aria-hidden="true" />
            Scripts
          </Link>
        ) : null}
        <PageHeader title="New script">
          From an idea to something you can read out loud: scenes with words,
          text on screen and shots, timed to the length you pick.
        </PageHeader>
        {setup ? (
          <ScriptSetupForm
            key={setup.clientId}
            setup={setup}
            writing={writingFor !== null}
            error={error?.id === setup.clientId ? error.message : null}
            onChange={(change) =>
              setupStore.set((current) => (current ? change(current) : null))
            }
            onWrite={() => void write()}
            onManual={() => void writeMyself()}
          />
        ) : null}
        {isFirst ? (
          <p className="mt-8 max-w-[65ch] text-sm leading-6 text-secondary">
            Recorded something already?{' '}
            <Link to={transcriptPath(hasAccount, 'new')} className={textLink}>
              Paste its transcript
            </Link>{' '}
            to get captions, titles and short versions.
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Scripts"
        action={
          canWrite ? (
            <div className="flex flex-wrap gap-3">
              <Link
                to={transcriptPath(hasAccount, 'new')}
                className={secondaryButton}
              >
                <Captions size={17} aria-hidden="true" />
                Paste a transcript
              </Link>
              <button
                type="button"
                onClick={startNew}
                className={primaryButton}
              >
                <Plus size={17} aria-hidden="true" />
                New script
              </button>
            </div>
          ) : null
        }
      />
      {setup?.touched ? (
        <p className="mt-4 text-sm leading-6 text-secondary">
          A new script is half set up.{' '}
          <Link
            to={`${listPath}?new=1`}
            className="text-amber underline underline-offset-4 hover:text-primary"
          >
            Go on with it
          </Link>
        </p>
      ) : null}
      <div className="mt-6">
        <ScriptList />
      </div>
      {canWrite ? <TranscriptList /> : null}
    </div>
  );
}
