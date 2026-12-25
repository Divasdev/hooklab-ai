import type { ProductionContent } from '../../types/production';
import type { Scene } from '../../types/scripts';
import { describeCamera, leftovers } from '../../utils/production';
import { partLabels } from '../../utils/scripts';
import { field, quietButton } from '../styles';

/** Notes of scenes the script no longer has. Nothing is thrown away unasked. */
export function Leftovers({
  scenes,
  content,
  onMove,
  onDrop,
}: {
  scenes: Scene[];
  content: ProductionContent;
  onMove: (from: string, to: string) => void;
  onDrop: (id: string) => void;
}) {
  const items = leftovers(content, scenes);
  if (items.length === 0) return null;
  return (
    <section className="mt-10 max-w-3xl border-t border-white/10 pt-6">
      <h2 className="font-display text-lg font-semibold text-primary">
        From scenes that are no longer in the script
      </h2>
      <p className="mt-1 max-w-[65ch] text-sm leading-6 text-secondary">
        If the scene comes back, its notes do too. You can also give them to
        another scene.
      </p>
      <ul className="mt-3 divide-y divide-white/10 border-y border-white/10">
        {items.map(({ id, shot, takes }) => {
          const summary =
            [
              describeCamera(shot),
              shot.place,
              shot.props,
              shot.note,
              ...shot.broll.map(({ text }) => text),
              takes.length > 0 &&
                `${takes.length} ${takes.length === 1 ? 'take' : 'takes'}`,
            ]
              .filter(Boolean)
              .join('. ') || 'Empty notes';
          return (
            <li
              key={id}
              className="flex flex-wrap items-center gap-x-4 gap-y-2 py-4"
            >
              <p className="min-w-0 flex-1 basis-64 break-words text-sm leading-6 text-primary">
                {summary}
              </p>
              <select
                aria-label={`Give to a scene: ${summary}`}
                value=""
                onChange={(event) => onMove(id, event.target.value)}
                className={`${field} !w-auto`}
              >
                <option value="">Give to…</option>
                {scenes.map((scene, index) => (
                  <option key={scene.id} value={scene.id}>
                    Scene {index + 1}, {partLabels[scene.part]}
                  </option>
                ))}
              </select>
              <button
                type="button"
                aria-label={`Delete: ${summary}`}
                onClick={() => onDrop(id)}
                className={quietButton}
              >
                Delete
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
