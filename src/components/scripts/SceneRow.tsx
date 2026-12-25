import {
  ArrowDown,
  ArrowUp,
  CopyPlus,
  MoreHorizontal,
  PencilLine,
  Plus,
  Trash2,
  WandSparkles,
} from 'lucide-react';
import { useId, useState } from 'react';

import { partHints } from '../../data/scripts';
import {
  sceneParts,
  scriptLimits,
  type Scene,
  type SceneEdit,
  type ScenePart,
} from '../../types/scripts';
import {
  openFillIn,
  openNumbers,
  partLabels,
  sceneSeconds,
} from '../../utils/scripts';
import { NumberWarning } from '../NumberWarning';
import { field, plainIconButton, quietButton, textArea } from '../styles';
import { GrowingText } from '../ui/GrowingText';
import { Menu } from '../ui/Menu';
import { SceneChange, type SceneProposal } from './SceneChange';

export interface SceneActions {
  change: (id: string, change: Partial<Scene>) => void;
  move: (id: string, by: -1 | 1) => void;
  duplicate: (id: string) => void;
  addAfter: (id: string) => void;
  remove: (id: string) => void;
  ask: (id: string, edit: SceneEdit, instruction?: string) => void;
  accept: (id: string) => void;
  discard: (id: string) => void;
}

interface SceneRowProps {
  scene: Scene;
  index: number;
  count: number;
  hook: string;
  proposal: SceneProposal | undefined;
  rewritesLeft: number | null;
  actions: SceneActions;
}

const small = 'mb-1.5 block text-xs text-secondary';

/** One scene the way a shooting script shows it: what is said, what is seen. */
export function SceneRow({
  scene,
  index,
  count,
  hook,
  proposal,
  rewritesLeft,
  actions,
}: SceneRowProps) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const number = index + 1;
  const isFirst = index === 0;
  const isLast = index === count - 1;
  const isFull = count >= scriptLimits.scenes;
  const fillIn = openFillIn(scene);
  const showsChange = open || proposal !== undefined;
  // Not "disabled": the button in use would lose the keyboard at the end.
  const move = (by: -1 | 1): void => {
    if (by === -1 ? !isFirst : !isLast) actions.move(scene.id, by);
  };

  return (
    <li
      id={`scene-${scene.id}`}
      aria-label={`Scene ${number}, ${partLabels[scene.part]}`}
      className="scroll-mt-28 py-6"
    >
      <div className="flex items-center gap-x-2">
        <span className="font-display text-lg font-semibold tabular-nums text-primary">
          {number}
        </span>
        <select
          aria-label={`Part of scene ${number}`}
          value={scene.part}
          onChange={(event) =>
            actions.change(scene.id, { part: event.target.value as ScenePart })
          }
          className="min-h-11 min-w-0 rounded-md border border-transparent bg-transparent px-1.5 text-sm font-medium text-primary outline-none transition-colors hover:border-white/15 focus:border-cyan focus:ring-2 focus:ring-cyan/30 [&>option]:bg-surface"
        >
          {sceneParts.map((part) => (
            <option key={part} value={part}>
              {partLabels[part]}
            </option>
          ))}
        </select>
        <span className="shrink-0 text-sm tabular-nums text-secondary">
          <span className="sr-only">about </span>
          {sceneSeconds(scene)} s
        </span>
        <div className="ml-auto flex items-center">
          <button
            type="button"
            aria-label={`Move scene ${number} up`}
            title="Move up"
            aria-disabled={isFirst}
            data-move={`${scene.id}:-1`}
            onClick={() => move(-1)}
            className={`${plainIconButton} aria-disabled:cursor-not-allowed aria-disabled:opacity-40`}
          >
            <ArrowUp size={17} aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={`Move scene ${number} down`}
            title="Move down"
            aria-disabled={isLast}
            data-move={`${scene.id}:1`}
            onClick={() => move(1)}
            className={`${plainIconButton} aria-disabled:cursor-not-allowed aria-disabled:opacity-40`}
          >
            <ArrowDown size={17} aria-hidden="true" />
          </button>
          <Menu
            label={`More for scene ${number}`}
            buttonClassName={plainIconButton}
            items={[
              !isFull && {
                label: 'Add a scene after this',
                Icon: Plus,
                onSelect: () => actions.addAfter(scene.id),
              },
              !isFull && {
                label: 'Duplicate',
                Icon: CopyPlus,
                onSelect: () => actions.duplicate(scene.id),
              },
              {
                label: 'Delete scene',
                Icon: Trash2,
                tone: 'danger',
                onSelect: () => actions.remove(scene.id),
              },
            ]}
          >
            <MoreHorizontal size={17} aria-hidden="true" />
          </Menu>
        </div>
      </div>

      <div className="mt-2 grid gap-x-6 gap-y-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="min-w-0">
          <label htmlFor={`${id}-say`} className={small}>
            Say
          </label>
          <GrowingText
            id={`${id}-say`}
            value={scene.spoken}
            maxLength={scriptLimits.spoken}
            placeholder={partHints[scene.part]}
            onChange={(event) =>
              actions.change(scene.id, { spoken: event.target.value })
            }
            className={`${textArea} min-h-20 text-base leading-7`}
          />
          {fillIn ? (
            <p className="mt-2 flex gap-2 text-sm leading-6 text-amber">
              <PencilLine
                size={15}
                aria-hidden="true"
                className="mt-1 shrink-0"
              />
              <span>
                <span className="font-semibold">You add:</span> {fillIn}
              </span>
            </p>
          ) : null}
          <NumberWarning numbers={openNumbers(scene)} />
        </div>
        <div className="grid min-w-0 content-start gap-3">
          <div>
            <label htmlFor={`${id}-screen`} className={small}>
              Text on screen
            </label>
            <input
              id={`${id}-screen`}
              type="text"
              value={scene.onScreen}
              maxLength={scriptLimits.onScreen}
              onChange={(event) =>
                actions.change(scene.id, { onScreen: event.target.value })
              }
              className={field}
            />
          </div>
          <div>
            <label htmlFor={`${id}-shot`} className={small}>
              Shot
            </label>
            <GrowingText
              id={`${id}-shot`}
              value={scene.visual}
              maxLength={scriptLimits.visual}
              onChange={(event) =>
                actions.change(scene.id, { visual: event.target.value })
              }
              className={textArea}
            />
          </div>
          <div className="flex items-center gap-2">
            <label
              htmlFor={`${id}-hold`}
              className="text-xs leading-5 text-secondary"
            >
              Seconds without talking
            </label>
            <input
              id={`${id}-hold`}
              type="number"
              inputMode="numeric"
              min={0}
              max={scriptLimits.hold}
              step={1}
              value={scene.hold || ''}
              placeholder="0"
              onChange={(event) =>
                actions.change(scene.id, {
                  hold: Math.min(
                    scriptLimits.hold,
                    Math.max(0, Number(event.target.value) || 0),
                  ),
                })
              }
              className={`${field} !w-20 tabular-nums`}
            />
          </div>
        </div>
      </div>

      <button
        type="button"
        aria-expanded={showsChange}
        onClick={() => {
          // An answer that is waiting is decided with its own two buttons.
          if (!proposal) setOpen((current) => !current);
        }}
        className={`${quietButton} -mx-2 mt-2`}
      >
        <WandSparkles size={16} aria-hidden="true" />
        Change with AI
      </button>
      {showsChange ? (
        <SceneChange
          scene={scene}
          number={number}
          hook={isFirst ? hook : ''}
          proposal={proposal}
          left={rewritesLeft}
          onAsk={(edit, instruction) =>
            actions.ask(scene.id, edit, instruction)
          }
          onAccept={() => {
            setOpen(false);
            actions.accept(scene.id);
          }}
          onDiscard={() => actions.discard(scene.id)}
        />
      ) : null}
    </li>
  );
}
