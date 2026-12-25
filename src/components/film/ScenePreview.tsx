import {
  ImagePlus,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';

import { coveredEdges, textSizeLabels } from '../../data/production';
import {
  textSizes,
  type Shot,
  type TextPlacement,
} from '../../types/production';
import type { Scene, Script } from '../../types/scripts';
import { clock } from '../../utils/prompter';
import { sceneSeconds } from '../../utils/scripts';
import { ChoiceGroup } from '../ChoiceGroup';
import { plainIconButton, quietButton, secondaryButton } from '../styles';
import { textClass, textStyle } from './frameText';
import { SceneFrame, type LocalMedia } from './SceneFrame';

const heights = { Top: 22, Middle: 45, Bottom: 60 } as const;
type Height = keyof typeof heights;
const heightNames = Object.keys(heights) as Height[];

const inside = (value: number): number => Math.min(95, Math.max(5, value));
/** An empty scene still shows for a moment. */
const lengthOf = (scene: Scene): number => Math.max(1, sceneSeconds(scene));

/**
 * What the opening, or any other scene, will look like on a phone: the text on
 * screen where the creator puts it, the edges the app covers, and the scenes
 * running in the time they take to say.
 */
export function ScenePreview({
  platform,
  scenes,
  scene,
  shot,
  media,
  onSelect,
  onPlace,
  onMedia,
}: {
  platform: Script['platform'];
  scenes: Scene[];
  scene: Scene;
  shot: Shot;
  media: LocalMedia | undefined;
  onSelect: (sceneId: string) => void;
  onPlace: (text: Partial<TextPlacement>) => void;
  onMedia: (file: File | null) => void;
}) {
  const frameRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLButtonElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [guides, setGuides] = useState(true);
  /** On a phone the settings would push the shot itself off the screen. */
  const [showsSettings, setShowsSettings] = useState(false);
  const [isCovered, setIsCovered] = useState(false);
  const [dragged, setDragged] = useState<{ x: number; y: number } | null>(null);
  const [playing, setPlaying] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const placement = { ...shot.text, ...dragged };
  const edges = coveredEdges[platform];
  const index = scenes.findIndex(({ id }) => id === scene.id);
  const before = scenes
    .slice(0, index)
    .reduce((sum, item) => sum + lengthOf(item), 0);
  const total = scenes.reduce((sum, item) => sum + lengthOf(item), 0);
  const words = scene.spoken.trim().split(/\s+/).filter(Boolean);
  const isRunning = playing || elapsed > 0;
  const said = Math.ceil(
    (elapsed / Math.max(0.5, lengthOf(scene) - scene.hold)) * words.length,
  );

  // Whatever scene is shown next starts from its beginning.
  const shownId = useRef(scene.id);
  if (shownId.current !== scene.id) {
    shownId.current = scene.id;
    setElapsed(0);
    setDragged(null);
  }

  const elapsedRef = useRef(elapsed);
  elapsedRef.current = elapsed;
  const next = scenes[index + 1]?.id;
  const length = lengthOf(scene);
  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let last = performance.now();
    let time = elapsedRef.current;
    const tick = (now: number): void => {
      time += Math.min(0.25, (now - last) / 1000);
      last = now;
      if (time < length) {
        setElapsed(time);
        frame = requestAnimationFrame(tick);
      } else if (next) {
        selectRef.current(next);
      } else {
        setElapsed(length);
        setPlaying(false);
      }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, length, next, scene.id]);
  // Measured, because the text wraps differently for every size and language.
  useLayoutEffect(() => {
    const frame = frameRef.current?.getBoundingClientRect();
    const text = textRef.current?.getBoundingClientRect();
    setIsCovered(
      Boolean(
        frame &&
        text &&
        frame.width > 0 &&
        (text.top < frame.top + (frame.height * edges.top) / 100 - 1 ||
          text.bottom >
            frame.bottom - (frame.height * edges.bottom) / 100 + 1 ||
          text.left < frame.left + (frame.width * edges.left) / 100 - 1 ||
          text.right > frame.right - (frame.width * edges.right) / 100 + 1),
      ),
    );
  }, [placement.x, placement.y, placement.size, placement.box, scene, edges]);

  const drag = (event: PointerEvent<HTMLButtonElement>): void => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const frame = frameRef.current?.getBoundingClientRect();
    if (!frame) return;
    setDragged({
      x: inside(((event.clientX - frame.left) / frame.width) * 100),
      y: inside(((event.clientY - frame.top) / frame.height) * 100),
    });
  };
  const drop = (): void => {
    if (dragged) onPlace(dragged);
    setDragged(null);
  };
  const nudge = (event: KeyboardEvent): void => {
    const by = {
      ArrowLeft: [-2, 0],
      ArrowRight: [2, 0],
      ArrowUp: [0, -2],
      ArrowDown: [0, 2],
    }[event.key];
    if (!by) return;
    event.preventDefault();
    onPlace({
      x: inside(placement.x + by[0]),
      y: inside(placement.y + by[1]),
    });
  };
  const play = (): void => {
    const isAtEnd = !next && elapsed >= length;
    if (isAtEnd) {
      setElapsed(0);
      elapsedRef.current = 0;
      onSelect(scenes[0].id);
    }
    setPlaying(!playing);
  };

  const hasText = scene.onScreen.trim() !== '';
  const shade = 'pointer-events-none absolute bg-black/45';

  return (
    <div className="mx-auto w-full max-w-[14rem] lg:mx-0 lg:max-w-[17rem]">
      <div ref={frameRef}>
        <SceneFrame
          size={shot.size}
          media={media}
          className="rounded-lg border border-white/15"
        >
          {guides ? (
            <div aria-hidden="true">
              <span
                className={`${shade} inset-x-0 top-0 border-b border-dashed border-white/50`}
                style={{ height: `${edges.top}%` }}
              />
              <span
                className={`${shade} inset-x-0 bottom-0 border-t border-dashed border-white/50`}
                style={{ height: `${edges.bottom}%` }}
              />
              {(['left', 'right'] as const).map((side) => (
                <span
                  key={side}
                  className={`${shade} border-dashed border-white/50 ${side === 'left' ? 'left-0 border-r' : 'right-0 border-l'}`}
                  style={{
                    width: `${edges[side]}%`,
                    top: `${edges.top}%`,
                    bottom: `${edges.bottom}%`,
                  }}
                />
              ))}
              <span className="absolute inset-x-0 bottom-2 px-3 text-center text-xs leading-4 text-white/85">
                {platform} may cover the shaded edges
              </span>
            </div>
          ) : null}
          {hasText ? (
            <button
              ref={textRef}
              type="button"
              aria-label={`Text on screen: ${scene.onScreen}. Move it with the arrow keys.`}
              onPointerDown={(event) => {
                event.currentTarget.setPointerCapture(event.pointerId);
              }}
              onPointerMove={drag}
              onPointerUp={drop}
              onPointerCancel={() => setDragged(null)}
              onKeyDown={nudge}
              className={`${textClass(placement.box)} cursor-grab touch-none select-none active:cursor-grabbing active:!scale-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber`}
              style={{
                ...textStyle(placement),
                transform: 'translate(-50%, -50%)',
              }}
            >
              {scene.onScreen}
            </button>
          ) : null}
        </SceneFrame>
      </div>

      <div className="mt-2 flex items-center gap-1">
        <button
          type="button"
          aria-label={playing ? 'Pause the preview' : 'Play the preview'}
          onClick={play}
          className={plainIconButton}
        >
          {playing ? (
            <Pause size={18} aria-hidden="true" />
          ) : (
            <Play size={18} aria-hidden="true" />
          )}
        </button>
        <div
          aria-hidden="true"
          className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-white/10"
        >
          <div
            className="h-full bg-amber"
            style={{ width: `${((before + elapsed) / total) * 100}%` }}
          />
        </div>
        <p className="shrink-0 px-1 text-xs tabular-nums text-secondary">
          {clock(before + elapsed)} / {clock(total)}
        </p>
        <button
          type="button"
          aria-label="Back to the opening"
          title="Back to the opening"
          onClick={() => {
            setElapsed(0);
            setPlaying(false);
            onSelect(scenes[0].id);
          }}
          className={plainIconButton}
        >
          <RotateCcw size={16} aria-hidden="true" />
        </button>
      </div>
      {words.length > 0 ? (
        <p className="mt-1 text-sm leading-6 text-secondary">
          <span className={isRunning ? 'text-primary' : ''}>
            {words.slice(0, isRunning ? said : undefined).join(' ')}
          </span>
          {isRunning ? ` ${words.slice(said).join(' ')}` : null}
        </p>
      ) : null}

      {hasText && isCovered ? (
        <p role="status" className="mt-2 text-sm leading-6 text-amber">
          Part of the text may be covered by {platform}.
        </p>
      ) : null}
      <button
        type="button"
        aria-expanded={showsSettings}
        onClick={() => setShowsSettings(!showsSettings)}
        className={`${quietButton} -mx-2 lg:hidden`}
      >
        <SlidersHorizontal size={16} aria-hidden="true" />
        Text and background
      </button>
      <div className={`mt-4 space-y-4 ${showsSettings ? '' : 'max-lg:hidden'}`}>
        {hasText ? (
          <>
            <ChoiceGroup
              label="Text position"
              values={heightNames}
              selectedValue={heightNames.find(
                (name) => heights[name] === placement.y && placement.x === 50,
              )}
              onChange={(name) => onPlace({ x: 50, y: heights[name] })}
            />
            <ChoiceGroup
              label="Text size"
              values={textSizes}
              selectedValue={placement.size}
              formatValue={(size) => textSizeLabels[size]}
              onChange={(size) => onPlace({ size })}
            />
            <label className="flex min-h-11 items-center gap-3 text-sm text-secondary">
              <input
                type="checkbox"
                checked={placement.box}
                onChange={(event) => onPlace({ box: event.target.checked })}
                className="h-5 w-5 shrink-0 accent-amber"
              />
              Dark box behind the text
            </label>
          </>
        ) : (
          <p className="text-sm leading-6 text-secondary">
            This scene has no text on screen.
          </p>
        )}
        <label className="flex min-h-11 items-center gap-3 text-sm text-secondary">
          <input
            type="checkbox"
            checked={guides}
            onChange={(event) => setGuides(event.target.checked)}
            className="h-5 w-5 shrink-0 accent-amber"
          />
          Show what the app covers (approximate)
        </label>
        <div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*,video/*"
            aria-label="Photo or video behind the text"
            className="sr-only"
            tabIndex={-1}
            onChange={(event) => {
              onMedia(event.target.files?.[0] ?? null);
              event.target.value = '';
            }}
          />
          <div className="flex flex-wrap items-center gap-x-2">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className={secondaryButton}
            >
              <ImagePlus size={16} aria-hidden="true" />
              {media ? 'Change background' : 'Try it on your footage'}
            </button>
            {media ? (
              <button
                type="button"
                onClick={() => onMedia(null)}
                className={quietButton}
              >
                <Trash2 size={16} aria-hidden="true" />
                Remove
              </button>
            ) : null}
          </div>
          <p className="mt-2 text-xs leading-5 text-secondary">
            A photo or video from this device. It is only shown in this tab: not
            uploaded, not saved, and gone when you close the page.
          </p>
        </div>
      </div>
    </div>
  );
}
