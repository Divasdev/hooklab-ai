import type { Scene } from '../types/scripts';
import { createLocalStore } from './localStore';
import { isRecord } from './scripts';
import { estimateSpeakSeconds } from './speakTime';

/** Words a minute that the app's own time estimates are based on. */
export const normalPace = 170;
export const paces = { min: 80, max: 260, step: 10 } as const;
/** Letter heights in pixels, from "at arm's length" to "across the room". */
export const prompterSizes = [24, 32, 40, 52, 68] as const;

export interface PrompterSettings {
  pace: number;
  /** Index into prompterSizes. */
  size: number;
  /** For reading off a glass plate in front of the lens. */
  mirror: boolean;
}

const within = (value: unknown, min: number, max: number, otherwise: number) =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, Math.round(value)))
    : otherwise;

/** How this device shows the teleprompter. */
export const prompterStore = createLocalStore(
  'hooklab_prompter',
  (value): PrompterSettings => {
    const settings = isRecord(value) ? value : {};
    return {
      pace: within(settings.pace, paces.min, paces.max, normalPace),
      size: within(settings.size, 0, prompterSizes.length - 1, 1),
      mirror: settings.mirror === true,
    };
  },
);

/** Seconds a scene takes at this pace. A silent one still needs a moment. */
export const promptSeconds = (
  { spoken, hold }: Pick<Scene, 'spoken' | 'hold'>,
  pace: number,
): number =>
  Math.max(1, (estimateSpeakSeconds(spoken) * normalPace) / pace + hold);

/** "1:05" */
export const clock = (seconds: number): string => {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
};
