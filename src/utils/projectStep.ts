import { filmPath, postPath, scriptsPath } from '../config/routes';
import type { Project } from '../types/projects';
import type { Script } from '../types/scripts';
import { resultsPath } from './resultsPath';

/** What a project needs next: a page to open, or something new to write. */
export type ProjectStep =
  | { kind: 'hooks'; label: string }
  | { kind: 'script'; label: string }
  | { kind: 'page'; label: string; to: string };

/**
 * One step after the other: hooks, script, film, post texts, results. It goes by
 * what is there, so someone who starts with a script is never sent back to hooks.
 */
export const nextStep = (
  project: Pick<Project, 'id' | 'status' | 'teamId'>,
  scripts: ReadonlyArray<Pick<Script, 'id' | 'projectId' | 'status'>>,
  finalHook: string,
): ProjectStep => {
  // Results are personal, so a team's project has none.
  if (project.status === 'published' && !project.teamId) {
    return {
      kind: 'page',
      label: 'Add its results',
      to: resultsPath('videos', { from: { kind: 'project', id: project.id } }),
    };
  }
  const own = scripts.filter(({ projectId }) => projectId === project.id);
  const ready = own.find(({ status }) => status === 'approved');
  if (ready) {
    return project.status === 'recorded' || project.status === 'published'
      ? {
          kind: 'page',
          label: 'Write post texts',
          to: postPath(true, ready.id),
        }
      : { kind: 'page', label: 'Film it', to: filmPath(true, ready.id) };
  }
  if (own.length > 0) {
    return {
      kind: 'page',
      label: 'Continue script',
      to: scriptsPath(true, own[0].id),
    };
  }
  return finalHook
    ? { kind: 'script', label: 'Write script' }
    : { kind: 'hooks', label: 'Generate hooks' };
};
