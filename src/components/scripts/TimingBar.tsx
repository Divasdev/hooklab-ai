import type { Scene } from '../../types/scripts';
import {
  countOpen,
  partLabels,
  sceneSeconds,
  scriptTiming,
} from '../../utils/scripts';

const describeFit = (difference: number, fit: string): string => {
  const seconds = Math.round(Math.abs(difference));
  if (fit === 'over') return `${seconds} s too long`;
  if (fit === 'short') return `${seconds} s still free`;
  return 'fits';
};

/** How long the script is, scene by scene, against the length it should have. */
export function TimingBar({
  scenes,
  target,
}: {
  scenes: Scene[];
  target: number;
}) {
  const { seconds, words, difference, fit } = scriptTiming(scenes, target);
  const scale = Math.max(target, seconds) || 1;
  const open = countOpen(scenes);

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-5 gap-y-1 text-sm">
        <p className="tabular-nums text-secondary">
          <span className="font-semibold text-primary">
            About {Math.round(seconds)} of {target} s
          </span>
          , {words} {words === 1 ? 'word' : 'words'},{' '}
          <span
            className={
              fit === 'over' ? 'font-semibold text-red' : 'text-secondary'
            }
          >
            {describeFit(difference, fit)}
          </span>
        </p>
        {open > 0 ? (
          <p className="text-amber">
            {open === 1
              ? '1 scene needs a detail from you'
              : `${open} scenes need a detail from you`}
          </p>
        ) : null}
      </div>
      <div
        aria-hidden="true"
        className="relative mt-2 flex h-2 gap-0.5 overflow-hidden rounded-full bg-white/10"
      >
        {scenes.map((scene, index) => (
          <span
            key={scene.id}
            title={`${index + 1}. ${partLabels[scene.part]}, about ${sceneSeconds(scene)} s`}
            className={`h-full transition-[width] duration-200 motion-reduce:transition-none ${
              fit === 'over'
                ? 'bg-red'
                : scene.part === 'opening'
                  ? 'bg-amber'
                  : 'bg-cyan'
            }`}
            style={{ width: `${(sceneSeconds(scene) / scale) * 100}%` }}
          />
        ))}
        {seconds > target ? (
          <span
            className="absolute inset-y-0 w-0.5 bg-primary"
            style={{ left: `${(target / scale) * 100}%` }}
          />
        ) : null}
      </div>
      <p className="mt-1.5 text-xs leading-5 text-secondary">
        An estimate from the number of words at a normal speaking pace.
      </p>
    </div>
  );
}
