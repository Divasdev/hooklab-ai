import type { Project } from '../types/projects';
import type { CreateHandoff } from './handoff';

/** Opens a project in Hook Studio with its own idea and platform. */
export const projectHandoff = (project: Project): CreateHandoff => ({
  kind: 'write',
  script: project.originalIdea.trim() || project.title,
  platform: project.platform,
  project: { id: project.id, title: project.title },
});

/** An idea typed in one box becomes a project: its start is the title. */
export const titleFrom = (idea: string): string => {
  const [line = ''] = idea.trim().split('\n');
  if (line.length <= 70) return line;
  const cut = line.slice(0, 70);
  return `${cut.slice(0, Math.max(40, cut.lastIndexOf(' ')))}…`;
};

const units: Array<[Intl.RelativeTimeFormatUnit, number]> = [
  ['day', 86_400],
  ['hour', 3600],
  ['minute', 60],
];

/** "5 minutes ago" up to a week, then the date. */
export const describeTime = (iso: string, now: number = Date.now()): string => {
  const seconds = Math.max(0, (now - Date.parse(iso)) / 1000);
  if (seconds < 60) return 'just now';
  if (seconds > 7 * 86_400) {
    return new Date(iso).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  }
  const [unit, size] =
    units.find(([, length]) => seconds >= length) ?? units[2];
  return new Intl.RelativeTimeFormat('en', { numeric: 'auto' }).format(
    -Math.floor(seconds / size),
    unit,
  );
};
