import {
  AArrowDown,
  AArrowUp,
  ChevronFirst,
  ChevronLast,
  FlipHorizontal2,
  Minus,
  Pause,
  Play,
  Plus,
  X,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';

import { useDialogFocus } from '../../hooks/useDialogFocus';
import { useLocalStore } from '../../hooks/useLocalStore';
import type { Scene } from '../../types/scripts';
import {
  clock,
  paces,
  promptSeconds,
  prompterSizes,
  prompterStore,
} from '../../utils/prompter';
import { partLabels } from '../../utils/scripts';
import { speakFit } from '../../utils/speakTime';
import { clearToasts } from '../../utils/toast';

export interface PromptScene {
  scene: Scene;
  number: number;
}

interface TeleprompterProps {
  scenes: PromptScene[];
  /** The length the video should have. Null when only a part is read. */
  target: number | null;
  onClose: () => void;
  onPracticed?: (fit: ReturnType<typeof speakFit>) => void;
  /** Offers to log what was read: seconds by scene id. */
  onTake?: (read: Map<string, number>) => void;
}

type Phase = 'ready' | 'countdown' | 'running' | 'paused' | 'done';

const countdownFrom = 3;
/** Where the words are read, from the top: close to the lens. */
const readingLine = 0.33;

const control =
  'grid h-12 min-w-12 shrink-0 place-items-center rounded-md border border-white/25 px-2 text-white transition hover:border-white/60 disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber';
const wide =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-md px-5 text-base font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber';

/**
 * The script, moving past a reading line at speaking pace. Each scene takes the
 * time its words need, so a pause in the script is a pause here. Scrolling by
 * hand is always possible: the text goes on from wherever it was left.
 */
export function Teleprompter({
  scenes,
  target,
  onClose,
  onPracticed,
  onTake,
}: TeleprompterProps) {
  const settings = useLocalStore(prompterStore);
  const { pace, size, mirror } = settings;
  const panelRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const blocks = useRef<Array<HTMLElement | null>>([]);
  const [phase, setPhase] = useState<Phase>('ready');
  const [count, setCount] = useState(countdownFrom);
  const [at, setAt] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [canLog, setCanLog] = useState(false);
  const position = useRef(0);
  const time = useRef(0);
  /** Seconds the reading line spent in each scene, and which ones it finished. */
  const spent = useRef<number[]>([]);
  const finished = useRef(new Set<number>());

  useDialogFocus(true, panelRef, onClose);

  // The screen must not go dark in the middle of a take.
  useEffect(() => {
    let lock: WakeLockSentinel | undefined;
    let closed = false;
    const hold = (): void => {
      if (document.visibilityState !== 'visible') return;
      navigator.wakeLock
        ?.request('screen')
        .then((sentinel) => {
          if (closed) void sentinel.release();
          else lock = sentinel;
        })
        .catch(() => undefined);
    };
    hold();
    document.addEventListener('visibilitychange', hold);
    return () => {
      closed = true;
      document.removeEventListener('visibilitychange', hold);
      void lock?.release();
    };
  }, []);

  const lineAt = (element: HTMLElement): number =>
    position.current + element.clientHeight * readingLine;
  const sceneAt = (line: number): number => {
    const found = blocks.current.findIndex(
      (block) => block && line < block.offsetTop + block.offsetHeight,
    );
    return found < 0 ? blocks.current.length - 1 : found;
  };

  const goTo = useCallback((index: number): void => {
    const element = textRef.current;
    const block = blocks.current[index];
    if (!element || !block) return;
    position.current = Math.max(
      0,
      block.offsetTop - element.clientHeight * readingLine,
    );
    element.scrollTop = position.current;
    setAt(index);
  }, []);

  // Bigger letters move everything: stay with the scene being read.
  const current = useRef(0);
  current.current = at;
  useLayoutEffect(() => goTo(current.current), [size, goTo]);

  useEffect(() => {
    if (phase !== 'countdown') return;
    if (count === 0) {
      setPhase('running');
      return;
    }
    const timer = window.setTimeout(() => setCount((value) => value - 1), 700);
    return () => window.clearTimeout(timer);
  }, [phase, count]);

  const paceRef = useRef(pace);
  paceRef.current = pace;
  useEffect(() => {
    if (phase !== 'running') return;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number): void => {
      const element = textRef.current;
      if (!element) return;
      // A tab in the background gets no frames; that time isn't reading time.
      const passed = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (Math.abs(element.scrollTop - position.current) > 2) {
        position.current = element.scrollTop;
      }
      const before = sceneAt(lineAt(element));
      const block = blocks.current[before];
      if (!block) return;
      position.current +=
        (block.offsetHeight /
          promptSeconds(scenes[before].scene, paceRef.current)) *
        passed;
      element.scrollTop = position.current;
      time.current += passed;
      spent.current[before] = (spent.current[before] ?? 0) + passed;
      const line = lineAt(element);
      const isOver = line >= block.offsetTop + block.offsetHeight;
      if (isOver) finished.current.add(before);
      setAt(sceneAt(line));
      setElapsed(Math.floor(time.current));
      if (isOver && before === scenes.length - 1) {
        setElapsed(time.current);
        setPhase('done');
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      setCanLog(finished.current.size > 0);
    };
  }, [phase, scenes]);

  const practiced = useRef(onPracticed);
  practiced.current = onPracticed;
  useEffect(() => {
    if (phase === 'done' && target !== null) {
      practiced.current?.(speakFit(time.current, target));
    }
  }, [phase, target]);

  const start = useCallback((): void => {
    // Nothing may lie over the words now.
    clearToasts();
    time.current = 0;
    spent.current = [];
    finished.current = new Set();
    setElapsed(0);
    setCanLog(false);
    setCount(countdownFrom);
    setPhase('countdown');
  }, []);
  const toggle = useCallback((): void => {
    if (phase === 'running') setPhase('paused');
    else if (phase === 'paused') setPhase('running');
    else if (phase === 'countdown') setPhase('ready');
    else {
      if (phase === 'done') goTo(0);
      start();
    }
  }, [phase, goTo, start]);
  const changePace = useCallback(
    (by: number): void =>
      void prompterStore.set((now) => ({
        ...now,
        pace: Math.min(paces.max, Math.max(paces.min, now.pace + by)),
      })),
    [],
  );
  const changeSize = (by: number): void =>
    void prompterStore.set((now) => ({
      ...now,
      size: Math.min(prompterSizes.length - 1, Math.max(0, now.size + by)),
    }));
  const step = useCallback(
    (by: number): void => {
      goTo(Math.min(scenes.length - 1, Math.max(0, current.current + by)));
      setPhase((now) => (now === 'done' ? 'ready' : now));
    },
    [goTo, scenes.length],
  );

  // Also what the buttons of a Bluetooth remote send.
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const isButton = event.target instanceof HTMLButtonElement;
      const run = {
        ' ': isButton ? undefined : toggle,
        ArrowUp: () => changePace(paces.step),
        ArrowDown: () => changePace(-paces.step),
        ArrowLeft: () => step(-1),
        PageUp: () => step(-1),
        ArrowRight: () => step(1),
        PageDown: () => step(1),
      }[event.key];
      if (!run) return;
      event.preventDefault();
      run();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [toggle, changePace, step]);

  const log = (): void => {
    onTake?.(
      new Map(
        [...finished.current].map((index) => [
          scenes[index].scene.id,
          spent.current[index] ?? 0,
        ]),
      ),
    );
    finished.current = new Set();
    spent.current = [];
    setCanLog(false);
  };

  const isMoving = phase === 'running' || phase === 'countdown';
  const seconds = Math.round(elapsed);
  const over = target === null ? 0 : seconds - target;

  return createPortal(
    <div
      ref={panelRef}
      role="dialog"
      aria-modal="true"
      aria-label="Teleprompter"
      data-fullscreen
      className="pb-safe fixed inset-0 z-50 flex h-dvh flex-col bg-black text-white"
    >
      <div className="flex items-center gap-2 px-3 py-2 sm:px-5">
        <button
          type="button"
          aria-label="Close teleprompter"
          onClick={onClose}
          className={control}
        >
          <X size={20} aria-hidden="true" />
        </button>
        <p className="min-w-0 flex-1 truncate px-1 text-sm tabular-nums text-white/80">
          <span className="font-semibold text-white">
            Scene {scenes[at]?.number}
          </span>
          <span className="max-sm:sr-only">
            , {partLabels[scenes[at]?.scene.part ?? 'body']}
          </span>{' '}
          <span className="ml-2">
            {clock(elapsed)}
            {target === null ? null : (
              <span className="max-sm:sr-only"> of {clock(target)}</span>
            )}
          </span>
        </p>
        <button
          type="button"
          aria-label="Smaller text"
          disabled={size === 0}
          onClick={() => changeSize(-1)}
          className={control}
        >
          <AArrowDown size={20} aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Larger text"
          disabled={size === prompterSizes.length - 1}
          onClick={() => changeSize(1)}
          className={control}
        >
          <AArrowUp size={20} aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Mirror the text"
          aria-pressed={mirror}
          onClick={() =>
            prompterStore.set((now) => ({ ...now, mirror: !now.mirror }))
          }
          className={`${control} aria-pressed:border-amber aria-pressed:text-amber`}
        >
          <FlipHorizontal2 size={20} aria-hidden="true" />
        </button>
      </div>

      <div className="relative min-h-0 flex-1">
        <div
          ref={textRef}
          tabIndex={0}
          role="region"
          aria-label="Script"
          onClick={() => {
            if (phase === 'running' || phase === 'paused') toggle();
          }}
          className="no-scrollbar relative h-full overflow-y-auto px-8 focus-visible:outline-none sm:px-14"
          style={{ transform: mirror ? 'scaleX(-1)' : undefined }}
        >
          <div style={{ height: `${readingLine * 100}%` }} />
          <div
            className="mx-auto max-w-4xl font-display leading-[1.35]"
            style={{ fontSize: prompterSizes[size] }}
          >
            {scenes.map(({ scene, number }, index) => (
              <section
                key={scene.id}
                ref={(element) => {
                  blocks.current[index] = element;
                }}
                aria-label={`Scene ${number}`}
                className={`whitespace-pre-wrap break-words pb-[0.9em] transition-colors ${
                  index === at ? 'text-white' : 'text-white/60'
                }`}
              >
                {scene.spoken.trim() || (
                  <span className="text-[0.6em] text-white/75">
                    Nothing to say here
                    {scene.visual.trim() ? `: ${scene.visual.trim()}` : ''}
                  </span>
                )}
              </section>
            ))}
          </div>
          <div style={{ height: `${(1 - readingLine) * 100}%` }} />
        </div>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-[max(0.5rem,calc(50%-30rem))] h-0 w-0 -translate-y-1/2 border-y-[9px] border-l-[14px] border-y-transparent border-l-amber"
          style={{
            top: `calc(${readingLine * 100}% + ${prompterSizes[size] * 0.68}px)`,
          }}
        />
        {phase === 'countdown' ? (
          <p
            aria-live="assertive"
            className="pointer-events-none absolute inset-0 grid place-items-center bg-black/60 font-display text-8xl font-semibold text-amber"
          >
            {count > 0 ? count : 'Go'}
          </p>
        ) : null}
      </div>

      <div className="border-t border-white/15 px-3 py-3 sm:px-5">
        {phase === 'done' ? (
          <p role="status" className="mb-3 text-center text-base">
            Read in {seconds} s.{' '}
            {target === null
              ? null
              : over > 0
                ? `That is ${over} s over. Shorten the longest scene, or speak a little faster.`
                : 'It fits.'}
          </p>
        ) : null}
        {phase === 'ready' ? (
          <p className="mb-3 text-center text-sm text-white/80 [@media(max-height:480px)]:sr-only">
            Read the line next to the arrow. Tap the text to pause.
          </p>
        ) : null}
        {onTake && canLog && !isMoving ? (
          <p className="mb-3 text-center">
            <button
              type="button"
              onClick={log}
              className={`${wide} border border-white/40 text-white hover:border-white`}
            >
              Log this as a take
            </button>
          </p>
        ) : null}
        <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
          <div className="flex grow items-center justify-center gap-2 sm:grow-0">
            <button
              type="button"
              aria-label="Previous scene"
              onClick={() => step(-1)}
              className={control}
            >
              <ChevronFirst size={20} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={toggle}
              className={`${wide} min-w-[8.5rem] flex-1 bg-amber text-black hover:brightness-110 sm:flex-none sm:px-10`}
            >
              {isMoving ? (
                <Pause size={18} aria-hidden="true" />
              ) : (
                <Play size={18} aria-hidden="true" />
              )}
              {isMoving
                ? 'Pause'
                : phase === 'paused'
                  ? 'Go on'
                  : phase === 'done'
                    ? 'Again'
                    : 'Start'}
            </button>
            <button
              type="button"
              aria-label="Next scene"
              onClick={() => step(1)}
              className={control}
            >
              <ChevronLast size={20} aria-hidden="true" />
            </button>
          </div>
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              aria-label="Slower"
              disabled={pace === paces.min}
              onClick={() => changePace(-paces.step)}
              className={control}
            >
              <Minus size={18} aria-hidden="true" />
            </button>
            <p
              aria-live="polite"
              className="min-w-36 text-center text-sm tabular-nums text-white/80"
            >
              {pace} words a minute
            </p>
            <button
              type="button"
              aria-label="Faster"
              disabled={pace === paces.max}
              onClick={() => changePace(paces.step)}
              className={control}
            >
              <Plus size={18} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
