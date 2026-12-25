import {
  Download,
  LoaderCircle,
  MoreHorizontal,
  Printer,
  ScrollText,
  WandSparkles,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useAccount } from '../../hooks/useAccount';
import { useAccountId } from '../../hooks/useAccountData';
import { useProductionSession } from '../../hooks/useProduction';
import { useProject, useProjectActions } from '../../hooks/useProjects';
import { errorMessage } from '../../services/api';
import { cloudMessage } from '../../services/cloud';
import { suggestShots } from '../../services/scriptApi';
import {
  productionLimits,
  type ProductionContent,
  type ShotIdea,
} from '../../types/production';
import type { Script } from '../../types/scripts';
import { remaining } from '../../utils/account';
import { trackEvent } from '../../utils/analytics';
import type { Stored } from '../../utils/documentSession';
import { downloadTextFile } from '../../utils/export';
import {
  addItem,
  addTake,
  changeShot,
  changeTake,
  countFilmed,
  dropNotes,
  moveNotes,
  planScenes,
  removeTake,
  restoreNotes,
  setDone,
  setFilmed,
  shotOf,
  toShootingNotes,
  withIdea,
} from '../../utils/production';
import { fileNameFor } from '../../utils/scripts';
import { showToast } from '../../utils/toast';
import { Notice } from '../Notice';
import {
  iconButton,
  primaryButton,
  quietButton,
  secondaryButton,
} from '../styles';
import { Menu } from '../ui/Menu';
import { GetReady } from './GetReady';
import { Leftovers } from './Leftovers';
import type { LocalMedia } from './SceneFrame';
import { ScenePreview } from './ScenePreview';
import { ShootingSheet } from './ShootingSheet';
import { ShotForm, type SceneChanges } from './ShotForm';
import { ShotList } from './ShotList';
import { Storyboard } from './Storyboard';
import { Teleprompter, type PromptScene } from './Teleprompter';

const views = ['board', 'list', 'ready'] as const;
type View = (typeof views)[number];
const viewLabels: Record<View, string> = {
  board: 'Scene by scene',
  list: 'Shot list',
  ready: 'Kit and checklist',
};

/** The recording workspace of a script that has scenes. */
export function FilmDesk({
  script,
  stored,
  active,
  scriptPath,
}: {
  script: Script;
  stored: Stored<ProductionContent>;
  /** False while another page is showing: nothing may lie over it then. */
  active: boolean;
  scriptPath: string;
}) {
  const hasAccount = useAccountId() !== '';
  const { session, state } = useProductionSession(script.id, stored);
  const { content, status } = state;
  const { plan, progress } = content;
  const { scenes } = script;
  const account = useAccount();
  const [view, setView] = useState<View>('board');
  const [selectedId, setSelectedId] = useState('');
  const [reading, setReading] = useState<PromptScene[] | null>(null);
  const [printing, setPrinting] = useState(false);
  const [media, setMedia] = useState<Record<string, LocalMedia>>({});
  const [ideas, setIdeas] = useState<
    | { state: 'asking' }
    | { state: 'failed'; message: string }
    | { state: 'ready'; byScene: Map<string, ShotIdea> }
    | null
  >(null);
  const alive = useRef(true);
  const mediaRef = useRef(media);
  mediaRef.current = media;
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      Object.values(mediaRef.current).forEach(({ url }) =>
        URL.revokeObjectURL(url),
      );
    };
  }, []);

  const scene = scenes.find(({ id }) => id === selectedId) ?? scenes[0];
  const number = scenes.indexOf(scene) + 1;
  const shot = shotOf(plan, scene.id);
  const filmed = countFilmed(progress, scenes);
  const places = useMemo(
    () => [
      ...new Set(
        planScenes(scenes, plan)
          .map((planned) => planned.shot.place.trim())
          .filter(Boolean),
      ),
    ],
    [scenes, plan],
  );

  /** Changes something, with a way back when it took something away. */
  const change = session.change;
  const withUndo = (
    message: string,
    apply: (now: ProductionContent) => ProductionContent,
    undo: (now: ProductionContent) => ProductionContent,
  ): void => {
    change(apply);
    showToast(message, { action: { label: 'Undo', run: () => change(undo) } });
  };
  const toggle = (id: string, isDone: boolean): void =>
    change((now) => setDone(now, id, isDone));
  /** Puts removed list items or takes back where they were. */
  const putBack = <T extends { id: string }>(items: T[], old: T[], item: T) =>
    items.some(({ id }) => id === item.id)
      ? items
      : [
          ...items.slice(0, old.indexOf(item)),
          item,
          ...items.slice(old.indexOf(item)),
        ];

  const applyIdeas = (chosen: Map<string, ShotIdea>): void => {
    change((now) =>
      [...chosen].reduce(
        (result, [id, idea]) =>
          scenes.some((item) => item.id === id)
            ? changeShot(result, id, (current) => withIdea(current, idea))
            : result,
        now,
      ),
    );
    dropIdeas([...chosen.keys()]);
  };
  const dropIdeas = (ids: string[]): void =>
    setIdeas((now) => {
      if (now?.state !== 'ready') return now;
      const byScene = new Map(now.byScene);
      ids.forEach((id) => byScene.delete(id));
      return byScene.size > 0 ? { ...now, byScene } : null;
    });
  const ask = async (): Promise<void> => {
    if (ideas?.state === 'asking') return;
    setIdeas({ state: 'asking' });
    try {
      const byScene = await suggestShots(
        script,
        session.getState().content.plan,
      );
      if (alive.current) setIdeas({ state: 'ready', byScene });
    } catch (error) {
      if (alive.current) {
        setIdeas({ state: 'failed', message: errorMessage(error) });
      }
    }
  };

  const sceneChanges: SceneChanges = {
    shot: (next) => change((now) => changeShot(now, scene.id, () => next)),
    addBroll: (text) =>
      change((now) =>
        changeShot(now, scene.id, ({ broll }) => ({
          broll: addItem(broll, text, productionLimits.broll),
        })),
      ),
    removeBroll: (item) =>
      withUndo(
        'Clip removed.',
        (now) =>
          changeShot(now, scene.id, ({ broll }) => ({
            broll: broll.filter(({ id }) => id !== item.id),
          })),
        (now) =>
          changeShot(now, scene.id, ({ broll }) => ({
            broll: putBack(broll, shot.broll, item),
          })),
      ),
    toggle,
    addTake: () => change((now) => addTake(now, scene.id)),
    changeTake: (id, next) => change((now) => changeTake(now, id, next)),
    removeTake: (take) =>
      withUndo(
        'Take removed.',
        (now) => removeTake(now, take.id),
        (now) => ({
          ...now,
          progress: {
            ...now.progress,
            takes: putBack(now.progress.takes, progress.takes, take),
          },
        }),
      ),
    useIdea: () => {
      const idea =
        ideas?.state === 'ready' ? ideas.byScene.get(scene.id) : undefined;
      if (idea) applyIdeas(new Map([[scene.id, idea]]));
    },
    dropIdea: () => dropIdeas([scene.id]),
  };

  const setBackground = (sceneId: string, file: File | null): void => {
    if (file && !/^(image|video)\//.test(file.type)) {
      showToast('Choose a photo or a video.', { tone: 'problem' });
      return;
    }
    const old = media[sceneId];
    if (old) URL.revokeObjectURL(old.url);
    setMedia((now) => {
      const next = { ...now };
      delete next[sceneId];
      return file
        ? {
            ...next,
            [sceneId]: {
              url: URL.createObjectURL(file),
              isVideo: file.type.startsWith('video/'),
            },
          }
        : next;
    });
  };

  const closeReading = useCallback(() => setReading(null), []);
  const logTakes = (read: Map<string, number>): void => {
    change((now) =>
      [...read].reduce(
        (result, [id, seconds]) => addTake(result, id, { seconds }),
        now,
      ),
    );
    showToast(
      read.size === 1
        ? 'Take logged.'
        : `A take logged for ${read.size} scenes.`,
    );
  };
  const download = (): void => {
    downloadTextFile(
      fileNameFor(`${script.title} shooting notes`, 'txt'),
      toShootingNotes(script, content),
      'text/plain;charset=utf-8',
    );
    trackEvent('script_exported', { method: 'shooting_notes' });
  };

  const left = remaining(account.status, 'rewrite');
  const ready = ideas?.state === 'ready' ? ideas.byScene : null;
  const saveLabel =
    status === 'saved'
      ? hasAccount
        ? 'Saved'
        : 'Saved in this browser'
      : status === 'failed'
        ? 'Not saved'
        : 'Saving…';

  return (
    <div className="mt-1">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <p className="flex flex-wrap gap-x-3 text-sm leading-6 text-secondary">
          <span className="tabular-nums">
            {filmed} of {scenes.length} scenes filmed
          </span>
          <span
            role="status"
            className={status === 'failed' ? 'text-amber' : ''}
          >
            {saveLabel}
          </span>
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              setReading(
                scenes.map((item, index) => ({
                  scene: item,
                  number: index + 1,
                })),
              )
            }
            className={primaryButton}
          >
            <ScrollText size={16} aria-hidden="true" />
            Teleprompter
          </button>
          <Menu
            label="Shooting notes"
            buttonClassName={iconButton}
            items={[
              {
                label: 'Print shooting notes',
                Icon: Printer,
                onSelect: () => setPrinting(true),
              },
              {
                label: 'Download shooting notes',
                Icon: Download,
                onSelect: download,
              },
            ]}
          >
            <MoreHorizontal size={18} aria-hidden="true" />
          </Menu>
        </div>
      </div>

      {state.problem ? (
        <div className="mt-4">
          <Notice
            action={
              state.gone ? null : (
                <button
                  type="button"
                  onClick={() => void session.flush()}
                  className={secondaryButton}
                >
                  Try again
                </button>
              )
            }
          >
            {state.gone
              ? 'This script was deleted somewhere else. Download the notes if you still need them.'
              : state.problem}
            {!state.gone && !state.atRisk
              ? ' Your changes are kept in this browser meanwhile.'
              : ''}
            {state.atRisk
              ? ' Download the notes before you close this page.'
              : ''}
          </Notice>
        </div>
      ) : null}
      {filmed === scenes.length && script.projectId && hasAccount ? (
        <AllFilmed projectId={script.projectId} />
      ) : null}

      <div
        role="group"
        aria-label="View"
        className="mt-5 flex gap-1 overflow-x-auto border-b border-white/10"
      >
        {views.map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={view === name}
            onClick={() => setView(name)}
            className="-mb-px min-h-11 shrink-0 border-b-2 border-transparent px-3 text-sm font-medium text-secondary transition-colors hover:text-cyan focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-amber aria-pressed:border-amber aria-pressed:text-primary"
          >
            {viewLabels[name]}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {view === 'board' ? (
          <>
            <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
              {ready ? (
                <>
                  <p role="status" className="text-sm leading-6 text-primary">
                    Shot ideas for {ready.size}{' '}
                    {ready.size === 1 ? 'scene' : 'scenes'}. Nothing changes
                    until you add them.
                  </p>
                  <button
                    type="button"
                    onClick={() => applyIdeas(ready)}
                    className={secondaryButton}
                  >
                    Add all
                  </button>
                  <button
                    type="button"
                    onClick={() => setIdeas(null)}
                    className={quietButton}
                  >
                    Drop them
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={ideas?.state === 'asking' || left === 0}
                    onClick={() => void ask()}
                    className={secondaryButton}
                  >
                    {ideas?.state === 'asking' ? (
                      <LoaderCircle
                        size={16}
                        aria-hidden="true"
                        className="animate-spin"
                      />
                    ) : (
                      <WandSparkles size={16} aria-hidden="true" />
                    )}
                    {ideas?.state === 'asking'
                      ? 'Planning the shots…'
                      : 'Suggest shots and B-roll'}
                  </button>
                  <p className="text-xs leading-5 text-secondary">
                    {left === 0
                      ? "You've used today's rewrites. You can still plan every shot yourself."
                      : `Fits the kit you have.${left === null ? '' : ` Uses 1 of ${left} rewrites left today.`}`}
                  </p>
                </>
              )}
            </div>
            {ideas?.state === 'failed' ? (
              <div className="mb-4">
                <Notice>{ideas.message}</Notice>
              </div>
            ) : null}
            <Storyboard
              scenes={scenes}
              content={content}
              media={media}
              selected={scene.id}
              onSelect={setSelectedId}
            />
            <div className="mt-6 grid gap-x-12 gap-y-9 lg:grid-cols-[17rem_minmax(0,1fr)]">
              <ScenePreview
                platform={script.platform}
                scenes={scenes}
                scene={scene}
                shot={shot}
                media={media[scene.id]}
                onSelect={setSelectedId}
                onPlace={(next) =>
                  change((now) =>
                    changeShot(now, scene.id, ({ text }) => ({
                      text: { ...text, ...next },
                    })),
                  )
                }
                onMedia={(file) => setBackground(scene.id, file)}
              />
              <ShotForm
                key={scene.id}
                scene={scene}
                number={number}
                shot={shot}
                progress={progress}
                kit={plan.kit}
                places={places}
                idea={ready?.get(scene.id)}
                scriptPath={scriptPath}
                onRead={() => setReading([{ scene, number }])}
                change={sceneChanges}
              />
            </div>
            <Leftovers
              scenes={scenes}
              content={content}
              onMove={(from, to) =>
                withUndo(
                  `Given to scene ${scenes.findIndex(({ id }) => id === to) + 1}.`,
                  (now) => moveNotes(now, from, to),
                  (now) => restoreNotes(now, content, [from, to]),
                )
              }
              onDrop={(id) =>
                withUndo(
                  'Notes deleted.',
                  (now) => dropNotes(now, id),
                  (now) => restoreNotes(now, content, [id]),
                )
              }
            />
          </>
        ) : view === 'list' ? (
          <ShotList
            scenes={scenes}
            content={content}
            onFilmed={(id, isDone) =>
              change((now) => setFilmed(now, id, isDone))
            }
            onToggle={toggle}
            onOpen={(id) => {
              setSelectedId(id);
              setView('board');
            }}
          />
        ) : (
          <GetReady
            scenes={scenes}
            content={content}
            scriptPath={scriptPath}
            onPlan={(next) =>
              change((now) => ({ ...now, plan: { ...now.plan, ...next } }))
            }
            onAdd={(text) =>
              change((now) => ({
                ...now,
                plan: {
                  ...now.plan,
                  checklist: addItem(
                    now.plan.checklist,
                    text,
                    productionLimits.checklist,
                  ),
                },
              }))
            }
            onToggle={toggle}
            onRemove={(item) => {
              const setList = (
                now: ProductionContent,
                checklist: typeof plan.checklist,
              ) => ({ ...now, plan: { ...now.plan, checklist } });
              withUndo(
                'Taken off the list.',
                (now) =>
                  setList(
                    now,
                    now.plan.checklist.filter(({ id }) => id !== item.id),
                  ),
                (now) =>
                  setList(
                    now,
                    putBack(now.plan.checklist, plan.checklist, item),
                  ),
              );
            }}
          />
        )}
      </div>

      {reading && active ? (
        <Teleprompter
          scenes={reading}
          target={reading.length === scenes.length ? script.seconds : null}
          onClose={closeReading}
          onPracticed={(fit) => trackEvent('practice_finished', { fit })}
          onTake={logTakes}
        />
      ) : null}
      {printing && active ? (
        <ShootingSheet
          script={script}
          content={content}
          onDone={() => setPrinting(false)}
        />
      ) : null}
    </div>
  );
}

/** Filming is done: the project can say so too. */
function AllFilmed({ projectId }: { projectId: string }) {
  const { data: project } = useProject(projectId);
  const { update } = useProjectActions();
  if (
    !project ||
    project.status === 'recorded' ||
    project.status === 'published'
  ) {
    return null;
  }
  return (
    <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm leading-6 text-primary">
      Every scene is filmed.
      <button
        type="button"
        disabled={update.isPending}
        onClick={() =>
          update.mutate(
            { id: projectId, change: { status: 'recorded' } },
            {
              onSuccess: () =>
                showToast(`“${project.title}” is marked as recorded.`),
              onError: (error) =>
                showToast(cloudMessage(error), { tone: 'problem' }),
            },
          )
        }
        className={secondaryButton}
      >
        Mark the project as recorded
      </button>
    </p>
  );
}
