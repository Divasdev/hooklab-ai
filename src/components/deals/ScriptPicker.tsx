import { scriptStatusLabels } from '../../data/scripts';
import type { Script } from '../../types/scripts';
import { Dialog } from '../ui/Dialog';

/** Which script a deliverable is made from. Those of its project come first. */
export function ScriptPicker({
  scripts,
  projectId,
  onPick,
  onClose,
}: {
  scripts: readonly Script[];
  projectId: string | null;
  onPick: (script: Script) => void;
  onClose: () => void;
}) {
  const isOwn = (script: Script): boolean =>
    projectId !== null && script.projectId === projectId;
  const sorted = [...scripts].sort(
    (a, b) => Number(isOwn(b)) - Number(isOwn(a)),
  );
  return (
    <Dialog title="Which script is it?" onClose={onClose}>
      {sorted.length === 0 ? (
        <p className="py-2 text-sm leading-6 text-secondary">
          You have no scripts yet. Start a project for this deliverable and
          write one there.
        </p>
      ) : (
        <ul className="divide-y divide-white/10 border-y border-white/10">
          {sorted.map((script) => (
            <li key={script.id}>
              <button
                type="button"
                onClick={() => onPick(script)}
                className="min-h-14 w-full px-1 py-2.5 text-left transition-colors hover:text-cyan focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-amber"
              >
                <span className="block break-words text-sm font-medium">
                  {script.title}
                </span>
                <span className="block text-xs text-secondary">
                  {script.platform}, {scriptStatusLabels[script.status]}
                  {isOwn(script) ? ', in this project' : ''}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
