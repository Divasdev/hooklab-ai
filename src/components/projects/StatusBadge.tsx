import { statusLabels } from '../../data/projects';
import type { Project } from '../../types/projects';

/** How far along, as a word and as five small steps. */
export function StatusBadge({
  project,
}: {
  project: Pick<Project, 'status' | 'archivedAt'>;
}) {
  const steps = Object.keys(statusLabels);
  const step = steps.indexOf(project.status) + 1;
  return (
    <span className="inline-flex items-center gap-2 text-xs text-secondary">
      <span aria-hidden="true" className="flex gap-0.5">
        {steps.map((name, index) => (
          <span
            key={name}
            className={`h-1.5 w-2.5 rounded-sm ${
              index < step
                ? step === steps.length
                  ? 'bg-cyan'
                  : 'bg-amber'
                : 'bg-white/15'
            }`}
          />
        ))}
      </span>
      {statusLabels[project.status]}
      {project.archivedAt ? ' · Archived' : ''}
    </span>
  );
}
