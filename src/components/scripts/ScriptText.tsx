import { partHints } from '../../data/scripts';
import { scriptLimits, type Scene } from '../../types/scripts';
import { partLabels, sceneSeconds } from '../../utils/scripts';
import { GrowingText } from '../ui/GrowingText';

/** Only the words, large and in one column, still tied to their scenes. */
export function ScriptText({
  scenes,
  onChange,
}: {
  scenes: Scene[];
  onChange: (id: string, change: Partial<Scene>) => void;
}) {
  return (
    <ol className="mt-5 max-w-[42rem] space-y-1">
      {scenes.map((scene, index) => (
        <li key={scene.id}>
          <label
            htmlFor={`text-${scene.id}`}
            className="flex justify-between gap-4 px-3 text-xs leading-5 text-secondary"
          >
            <span>
              {index + 1}. {partLabels[scene.part]}
            </span>
            <span className="tabular-nums">{sceneSeconds(scene)} s</span>
          </label>
          <GrowingText
            id={`text-${scene.id}`}
            value={scene.spoken}
            maxLength={scriptLimits.spoken}
            placeholder={partHints[scene.part]}
            onChange={(event) =>
              onChange(scene.id, { spoken: event.target.value })
            }
            className="min-h-11 w-full rounded-md border border-transparent bg-transparent px-3 py-2 text-lg leading-8 text-primary outline-none transition-colors placeholder:text-muted hover:border-white/10 focus:border-cyan focus:ring-2 focus:ring-cyan/30"
          />
        </li>
      ))}
    </ol>
  );
}
