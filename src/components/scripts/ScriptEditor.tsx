import {
  Check,
  Clapperboard,
  Copy,
  Download,
  FileText,
  LoaderCircle,
  Mic,
  MoreHorizontal,
  Plus,
  Trash2,
  WandSparkles,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Link } from 'react-router-dom';

import { filmPath } from '../../config/routes';
import { useAccount } from '../../hooks/useAccount';
import { useAccountId, useTeamId } from '../../hooks/useAccountData';
import { useLocalStore } from '../../hooks/useLocalStore';
import { usePageMeta } from '../../hooks/usePageMeta';
import { forgetPosts } from '../../hooks/usePosts';
import { useScriptActions } from '../../hooks/useScripts';
import { errorMessage } from '../../services/api';
import { cloudMessage } from '../../services/cloud';
import { editScene, writeScript } from '../../services/scriptApi';
import { scriptLimits, type Scene, type SceneEdit } from '../../types/scripts';
import { remaining } from '../../utils/account';
import { trackEvent } from '../../utils/analytics';
import { copyToClipboard } from '../../utils/clipboard';
import { downloadTextFile } from '../../utils/export';
import { createId, createLocalStore } from '../../utils/localStore';
import {
  fileNameFor,
  insertAfter,
  moveScene,
  newScene,
  partLabels,
  replaceHook,
  sceneFromDraft,
  scriptTiming,
  spokenText,
  toMarkdown,
  toPlainText,
} from '../../utils/scripts';
import type { ScriptSession, SessionState } from '../../utils/scriptSession';
import { showToast } from '../../utils/toast';
import { ChoiceGroup } from '../ChoiceGroup';
import { Notice } from '../Notice';
import { PutOnCalendar } from '../calendar/PutOnCalendar';
import { Teleprompter } from '../film/Teleprompter';
import {
  iconButton,
  primaryButton,
  quietButton,
  secondaryButton,
  sectionTitle,
} from '../styles';
import { CheckFacts } from '../research/CheckFacts';
import { ClientLinks } from '../team/ClientLinks';
import { Comments } from '../team/Comments';
import { ReviewPanel } from '../team/ReviewPanel';
import { GrowingText } from '../ui/GrowingText';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Menu } from '../ui/Menu';
import { BriefFields, type BriefChange } from './BriefFields';
import { SaveProblem } from './SaveProblem';
import { ScriptSteps } from './ScriptSteps';
import type { SceneProposal } from './SceneChange';
import { SceneRow, type SceneActions } from './SceneRow';
import { HookChange, ScriptProject } from './ScriptProject';
import { ScriptText } from './ScriptText';
import { ScriptVersions } from './ScriptVersions';
import { TimingBar } from './TimingBar';

const views = ['scenes', 'text'] as const;
type View = (typeof views)[number];
const viewStore = createLocalStore(
  'hooklab_script_view',
  (value): View => (value === 'text' ? 'text' : 'scenes'),
  { everywhere: true },
);

interface ScriptEditorProps {
  session: ScriptSession;
  state: SessionState;
  /** False while another page is showing: dialogs stay closed then. */
  active: boolean;
  onKeepAsNew: () => void;
  onDeleted: () => void;
}

export function ScriptEditor({
  session,
  state,
  active,
  onKeepAsNew,
  onDeleted,
}: ScriptEditorProps) {
  const hasAccount = useAccountId() !== '';
  const teamId = useTeamId();
  const { script, status } = state;
  const { remove, setProject } = useScriptActions();
  const account = useAccount();
  const view = useLocalStore(viewStore);
  const [proposals, setProposals] = useState<Record<string, SceneProposal>>({});
  const [rewrite, setRewrite] = useState<
    | { state: 'asking' }
    | { state: 'failed'; message: string }
    | { state: 'ready'; scenes: Scene[] }
    | null
  >(null);
  const [practising, setPractising] = useState(false);
  const closePractice = useCallback(() => setPractising(false), []);
  const [deleting, setDeleting] = useState(false);
  const [said, setSaid] = useState('');
  const [copied, setCopied] = useState(false);
  const titleId = useId();
  const alive = useRef(true);
  const focusNext = useRef<string | null>(null);
  usePageMeta(active ? `${script.title} – HookLab.AI` : null, '/app');

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1500);
    return () => window.clearTimeout(timer);
  }, [copied]);
  // A moved or added scene takes the keyboard with it.
  useLayoutEffect(() => {
    if (!focusNext.current) return;
    document.querySelector<HTMLElement>(focusNext.current)?.focus();
    focusNext.current = null;
  });

  const setScenes = useCallback(
    (change: (scenes: Scene[]) => Scene[]): void =>
      session.change((current) => {
        const scenes = change(current.scenes);
        return scenes === current.scenes ? current : { ...current, scenes };
      }),
    [session],
  );
  const setProposal = useCallback(
    (id: string, proposal: SceneProposal | null): void => {
      if (!alive.current) return;
      setProposals((current) => {
        const next = { ...current };
        if (proposal) next[id] = proposal;
        else delete next[id];
        return next;
      });
    },
    [],
  );

  const proposalsRef = useRef(proposals);
  proposalsRef.current = proposals;
  const actions = useMemo<SceneActions>(() => {
    const numberOf = (id: string): number =>
      session.getState().script.scenes.findIndex((scene) => scene.id === id) +
      1;
    const ask = async (
      id: string,
      edit: SceneEdit,
      instruction?: string,
    ): Promise<void> => {
      const { script: sent } = session.getState();
      const askedOn = sent.scenes.find((scene) => scene.id === id);
      if (!askedOn || proposalsRef.current[id]?.state === 'asking') return;
      setProposal(id, { state: 'asking' });
      try {
        const draft = await editScene(sent, id, edit, instruction);
        setProposal(id, { state: 'ready', draft, askedOn });
      } catch (error) {
        setProposal(id, { state: 'failed', message: errorMessage(error) });
      }
    };
    return {
      change: (id, change) =>
        setScenes((scenes) =>
          scenes.map((scene) =>
            scene.id === id ? { ...scene, ...change } : scene,
          ),
        ),
      move: (id, by) => {
        setScenes((scenes) => moveScene(scenes, id, by));
        focusNext.current = `[data-move="${id}:${by}"]`;
        setSaid(
          `Moved to place ${numberOf(id)} of ${session.getState().script.scenes.length}.`,
        );
      },
      duplicate: (id) =>
        setScenes((scenes) => {
          const scene = scenes.find((item) => item.id === id);
          if (!scene) return scenes;
          const copy = { ...scene, id: createId() };
          focusNext.current = `#scene-${copy.id} textarea`;
          return insertAfter(scenes, id, copy);
        }),
      addAfter: (id) =>
        setScenes((scenes) => {
          const scene = newScene();
          focusNext.current = `#scene-${scene.id} textarea`;
          return insertAfter(scenes, id, scene);
        }),
      remove: (id) => {
        const { scenes } = session.getState().script;
        const at = scenes.findIndex((scene) => scene.id === id);
        const removed = scenes[at];
        if (!removed) return;
        const neighbour = scenes[at + 1] ?? scenes[at - 1];
        if (neighbour) {
          focusNext.current = `#scene-${neighbour.id} textarea`;
        }
        setScenes((current) => current.filter((scene) => scene.id !== id));
        setProposal(id, null);
        showToast(`Scene ${at + 1} deleted.`, {
          action: {
            label: 'Undo',
            run: () =>
              setScenes((current) =>
                current.some((scene) => scene.id === id)
                  ? current
                  : insertAfter(current, scenes[at - 1]?.id ?? null, removed),
              ),
          },
        });
      },
      ask: (id, edit, instruction) => void ask(id, edit, instruction),
      accept: (id) => {
        const proposal = proposalsRef.current[id];
        if (proposal?.state !== 'ready') return;
        void session
          .replace('ai_scene', (current) => ({
            ...current,
            scenes: current.scenes.map((scene) =>
              scene.id === id
                ? {
                    ...sceneFromDraft(proposal.draft, id),
                    part: scene.part,
                    hold: scene.hold,
                  }
                : scene,
            ),
          }))
          .then((done) => {
            if (!done) return;
            setProposal(id, null);
            setSaid('The new version is in the script.');
          });
      },
      discard: (id) => setProposal(id, null),
    };
  }, [session, setScenes, setProposal]);

  const changeBrief = ({ brief, ...change }: BriefChange): void =>
    session.change((current) => ({
      ...current,
      ...change,
      brief: { ...current.brief, ...brief },
    }));

  const rewriteAll = async (): Promise<void> => {
    if (rewrite?.state === 'asking') return;
    setRewrite({ state: 'asking' });
    try {
      const { scenes } = await writeScript(session.getState().script);
      if (!alive.current) return;
      setRewrite({
        state: 'ready',
        scenes: scenes.map((draft) => sceneFromDraft(draft)),
      });
    } catch (error) {
      if (alive.current) {
        setRewrite({ state: 'failed', message: errorMessage(error) });
      }
    }
  };
  const acceptRewrite = async (): Promise<void> => {
    if (rewrite?.state !== 'ready') return;
    const { scenes } = rewrite;
    if (await session.replace('ai_script', (s) => ({ ...s, scenes }))) {
      setRewrite(null);
      setProposals({});
    }
  };

  const copyWords = async (): Promise<void> => {
    const ok = await copyToClipboard(spokenText(script.scenes));
    setCopied(ok);
    if (ok) trackEvent('script_exported', { method: 'copy' });
    else showToast("Copying didn't work here.", { tone: 'problem' });
  };
  const download = (kind: 'md' | 'txt'): void => {
    downloadTextFile(
      fileNameFor(script.title, kind),
      kind === 'md' ? toMarkdown(script) : toPlainText(script),
      kind === 'md'
        ? 'text/markdown;charset=utf-8'
        : 'text/plain;charset=utf-8',
    );
    trackEvent('script_exported', { method: kind });
  };

  const rewritesLeft = remaining(account.status, 'rewrite');
  const scriptsLeft = remaining(account.status, 'expand');
  const words = spokenText(script.scenes);
  const isEmpty = !words && script.scenes.every(({ visual }) => !visual);
  const canWrite =
    script.brief.idea.trim().length >= 10 ||
    script.brief.hook.trim().length >= 10;
  const saveLabel =
    status === 'saved'
      ? hasAccount
        ? 'Saved'
        : 'Saved in this browser'
      : status === 'failed' || status === 'conflict'
        ? 'Not saved'
        : 'Saving…';

  const writeButton = (
    <button
      type="button"
      disabled={!canWrite || rewrite?.state === 'asking' || scriptsLeft === 0}
      onClick={() => void rewriteAll()}
      className={secondaryButton}
    >
      {rewrite?.state === 'asking' ? (
        <LoaderCircle size={16} aria-hidden="true" className="animate-spin" />
      ) : (
        <WandSparkles size={16} aria-hidden="true" />
      )}
      {rewrite?.state === 'asking'
        ? 'Writing the script…'
        : isEmpty
          ? 'Write it for me'
          : 'Write it again from this'}
    </button>
  );

  return (
    <div>
      <ScriptSteps scriptId={script.id} step="write" />
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-72">
          <h1 className="sr-only" id={titleId}>
            {script.title}
          </h1>
          <GrowingText
            aria-label="Name of the script"
            value={script.title}
            maxLength={scriptLimits.title}
            onChange={(event) =>
              session.change((current) => ({
                ...current,
                // One line, also when more was pasted.
                title: event.target.value.replace(/\s*\n\s*/g, ' '),
              }))
            }
            className="-mx-2 min-h-11 w-[calc(100%+1rem)] rounded-md border border-transparent bg-transparent px-2 py-1 font-display !text-2xl font-semibold !leading-tight sm:!text-[1.75rem] tracking-[-0.01em] text-primary outline-none transition-colors hover:border-white/15 focus:border-cyan focus:ring-2 focus:ring-cyan/30"
          />
          <p className="mt-1 flex flex-wrap items-center gap-x-3 text-sm leading-6 text-secondary">
            <span>
              {script.platform}, {script.language}
            </span>
            <span
              role="status"
              className={
                status === 'failed' || status === 'conflict' ? 'text-amber' : ''
              }
            >
              {saveLabel}
            </span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!words}
            onClick={() => void copyWords()}
            className={secondaryButton}
          >
            {copied ? (
              <Check size={16} aria-hidden="true" />
            ) : (
              <Copy size={16} aria-hidden="true" />
            )}
            {copied ? 'Copied' : 'Copy words'}
          </button>
          <button
            type="button"
            disabled={!words}
            onClick={() => setPractising(true)}
            className={secondaryButton}
          >
            <Mic size={16} aria-hidden="true" />
            Rehearse
          </button>
          <Link
            to={filmPath(hasAccount, script.id)}
            className={
              script.status === 'approved' ? primaryButton : secondaryButton
            }
          >
            <Clapperboard size={16} aria-hidden="true" />
            Film it
          </Link>
          <Menu
            label="Export and more"
            buttonClassName={iconButton}
            items={[
              {
                label: 'Download notes (Markdown)',
                Icon: Download,
                onSelect: () => download('md'),
              },
              {
                label: 'Download notes (plain text)',
                Icon: FileText,
                onSelect: () => download('txt'),
              },
              {
                label:
                  script.status === 'approved'
                    ? 'Back to draft'
                    : 'Mark as ready to film',
                Icon: Check,
                onSelect: () =>
                  session.change((current) => ({
                    ...current,
                    status:
                      current.status === 'approved' ? 'draft' : 'approved',
                  })),
              },
              {
                label: 'Delete script',
                Icon: Trash2,
                tone: 'danger',
                onSelect: () => setDeleting(true),
              },
            ]}
          >
            <MoreHorizontal size={18} aria-hidden="true" />
          </Menu>
        </div>
      </header>
      {script.status === 'approved' ? (
        <p className="mt-2 flex items-center gap-2 text-sm font-medium text-cyan">
          <Check size={16} aria-hidden="true" />
          Ready to film
        </p>
      ) : null}

      <SaveProblem
        state={state}
        onRetry={() => void session.flush()}
        onResolve={(keep) => void session.resolve(keep)}
        onKeepAsNew={onKeepAsNew}
      />
      {state.recovered && status !== 'conflict' ? (
        <p role="status" className="mt-4 text-sm leading-6 text-secondary">
          Changes that weren't saved last time are back.
        </p>
      ) : null}
      {hasAccount && script.projectId ? (
        <HookChange
          projectId={script.projectId}
          script={script}
          onReplace={(hook) =>
            void session.replace('hook', (current) =>
              replaceHook(current, hook),
            )
          }
          onKeep={(keptHook) => changeBrief({ brief: { keptHook } })}
        />
      ) : null}
      {rewrite?.state === 'failed' ? (
        <div className="mt-5">
          <Notice
            action={
              <button
                type="button"
                onClick={() => setRewrite(null)}
                className={quietButton}
              >
                Dismiss
              </button>
            }
          >
            {rewrite.message}
          </Notice>
        </div>
      ) : rewrite?.state === 'ready' ? (
        <section
          aria-label="New version of the whole script"
          className="mt-5 rounded-lg bg-surface-elevated p-4 sm:p-5"
        >
          <h2 className="text-base font-semibold text-primary">
            New version, about{' '}
            {Math.round(scriptTiming(rewrite.scenes, script.seconds).seconds)} s
          </h2>
          <ol className="mt-3 max-w-[65ch] space-y-3">
            {rewrite.scenes.map((scene, index) => (
              <li key={scene.id} className="text-sm leading-6">
                <span className="text-secondary">
                  {index + 1}. {partLabels[scene.part]}
                </span>
                <span className="block whitespace-pre-wrap break-words text-base leading-7 text-primary">
                  {scene.spoken || scene.onScreen}
                </span>
              </li>
            ))}
          </ol>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void acceptRewrite()}
              className={primaryButton}
            >
              Use this script
            </button>
            <button
              type="button"
              onClick={() => setRewrite(null)}
              className={secondaryButton}
            >
              Keep mine
            </button>
            {isEmpty ? null : (
              <p className="text-xs leading-5 text-secondary">
                Your current text is kept under Earlier versions.
              </p>
            )}
          </div>
        </section>
      ) : null}

      <div className="mt-6 grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="min-w-0">
          <div className="bg-bg pb-3 md:sticky md:top-0 md:z-10 md:pt-3">
            <TimingBar scenes={script.scenes} target={script.seconds} />
          </div>
          <div className="mt-3">
            <ChoiceGroup
              label="Show"
              labelHidden
              values={views}
              selectedValue={view}
              formatValue={(value) =>
                value === 'scenes' ? 'Scenes' : 'Only the words'
              }
              onChange={(value) => viewStore.set(value)}
            />
          </div>
          <p role="status" className="sr-only">
            {said}
          </p>
          {isEmpty && rewrite === null && canWrite ? (
            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
              {writeButton}
              <p className="text-sm text-secondary">
                or fill in the scenes yourself.
              </p>
            </div>
          ) : null}
          {view === 'text' ? (
            <ScriptText scenes={script.scenes} onChange={actions.change} />
          ) : (
            <ol className="mt-2 divide-y divide-white/10">
              {script.scenes.map((scene, index) => (
                <SceneRow
                  key={scene.id}
                  scene={scene}
                  index={index}
                  count={script.scenes.length}
                  hook={script.brief.hook}
                  proposal={proposals[scene.id]}
                  rewritesLeft={rewritesLeft}
                  actions={actions}
                />
              ))}
            </ol>
          )}
          {script.scenes.length < scriptLimits.scenes ? (
            <button
              type="button"
              onClick={() => {
                const last = script.scenes[script.scenes.length - 1];
                if (last) actions.addAfter(last.id);
                else setScenes(() => [newScene('opening')]);
              }}
              className={`${secondaryButton} mt-3`}
            >
              <Plus size={16} aria-hidden="true" />
              Add a scene
            </button>
          ) : (
            <p className="mt-3 text-sm text-secondary">
              {scriptLimits.scenes} scenes is the most a script can have.
            </p>
          )}
          <CheckFacts script={script} />
        </div>

        <aside aria-label="About this script" className="min-w-0 space-y-9">
          {teamId ? (
            <>
              <ReviewPanel scriptId={script.id} isSaved={status === 'saved'} />
              <Comments
                target={{ scriptId: script.id }}
                scenes={script.scenes}
              />
              <ClientLinks target={{ scriptId: script.id }} />
            </>
          ) : null}
          {hasAccount ? (
            <section>
              <h2 className={`${sectionTitle} mb-2`}>Project</h2>
              <ScriptProject
                projectId={script.projectId}
                script={script}
                busy={setProject.isPending}
                onChange={(projectId) =>
                  setProject.mutate(
                    { id: script.id, projectId },
                    {
                      onError: (error) =>
                        showToast(cloudMessage(error), { tone: 'problem' }),
                    },
                  )
                }
              />
            </section>
          ) : null}
          <section>
            <h2 className={`${sectionTitle} mb-1`}>In your plan</h2>
            <PutOnCalendar
              fields={{
                title: script.title,
                scriptId: script.id,
                projectId: script.projectId,
                platform: script.platform,
                purpose: script.brief.goal,
              }}
              className={`${quietButton} -mx-2`}
            />
          </section>
          <section>
            <h2 className={`${sectionTitle} mb-3`}>Written from</h2>
            <BriefFields value={script} onChange={changeBrief} />
            <div className="mt-5">
              {writeButton}
              <p className="mt-2 text-xs leading-5 text-secondary">
                {scriptsLeft === 0
                  ? "You've used today's scripts and outlines. Everything else here still works."
                  : `You see the new version before anything is replaced.${scriptsLeft === null ? '' : ` ${scriptsLeft} left today.`}`}
              </p>
            </div>
          </section>
          <section>
            <h2 className={`${sectionTitle} mb-2`}>Earlier versions</h2>
            <ScriptVersions
              scriptId={script.id}
              onKeep={() => session.replace('manual', (current) => current)}
              onRestore={async (version) => {
                const done = await session.restore(version);
                if (done) showToast('The older version is back.');
                return done;
              }}
            />
          </section>
        </aside>
      </div>

      {active && practising ? (
        <Teleprompter
          scenes={script.scenes.map((scene, index) => ({
            scene,
            number: index + 1,
          }))}
          target={script.seconds}
          onClose={closePractice}
          onPracticed={(fit) => trackEvent('practice_finished', { fit })}
        />
      ) : null}
      {deleting && active ? (
        <ConfirmDialog
          title={`Delete “${script.title}”?`}
          confirmLabel="Delete script"
          busy={remove.isPending}
          onClose={() => setDeleting(false)}
          onConfirm={() =>
            remove.mutate(script.id, {
              onSuccess: () => {
                session.abandon();
                forgetPosts({ kind: 'script', id: script.id });
                onDeleted();
              },
              onError: (error) => {
                setDeleting(false);
                showToast(cloudMessage(error), { tone: 'problem' });
              },
            })
          }
        >
          The script, its earlier versions, its filming notes and its post texts
          are deleted for good.
        </ConfirmDialog>
      ) : null}
    </div>
  );
}
