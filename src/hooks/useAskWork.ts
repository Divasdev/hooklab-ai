import { useMemo, useRef } from 'react';

import { CloudError, cloudMessage } from '../services/cloud';
import type { AskContext } from '../types/ask';
import type { ResearchPlace } from '../types/research';
import { buildAskContext, placesOf, type AskWork } from '../utils/askContext';
import type { AskSubjectRef } from '../utils/chat';
import { useCalendar, useCalendarZone, useToday } from './useCalendar';
import { useProject, useProjectHooks } from './useProjects';
import { useResearch, type Research } from './useResearch';
import { useScripts } from './useScripts';

export type OpenWork =
  | { state: 'none' }
  | { state: 'loading' }
  | { state: 'missing' }
  /** Part of it couldn't be read, and half of it would give wrong answers. */
  | { state: 'failed'; message: string; retry: () => void }
  | {
      state: 'ready';
      work: AskWork;
      context: AskContext;
      places: ResearchPlace[];
      research: Research;
    };

const isMissing = (error: unknown): boolean =>
  error instanceof CloudError && error.problem === 'missing';

/** Everything about the piece of work the creator picked, and nothing else. */
export function useAskWork(subject: AskSubjectRef | null): OpenWork {
  const projectId = subject?.type === 'project' ? subject.id : undefined;
  const project = useProject(projectId);
  const hooks = useProjectHooks(projectId);
  const scripts = useScripts();
  const calendar = useCalendar();
  const { zone } = useCalendarZone();
  const today = useToday(zone);

  // A project can have several scripts; the one worked on last is meant.
  const script =
    (subject?.type === 'script'
      ? scripts.data?.find(({ id }) => id === subject.id)
      : subject?.type === 'project'
        ? scripts.data?.find((item) => item.projectId === subject.id)
        : null) ?? null;
  const places = useMemo(
    () => (subject ? placesOf(subject, script) : []),
    // Only these decide where notes are.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [subject, script?.id, script?.projectId],
  );
  const research = useResearch(places);
  const finalHook =
    hooks.data?.find(({ isSelected }) => isSelected)?.text ?? '';
  const found =
    subject?.type === 'project'
      ? project.data
      : subject?.type === 'script'
        ? script
        : subject;
  const isLoading =
    (subject?.type === 'project' && (project.isPending || hooks.isPending)) ||
    (subject?.type !== 'topic' && (scripts.isPending || calendar.loading)) ||
    research.loading;
  const { entries } = calendar;
  const problem =
    (project.error && !project.data && !isMissing(project.error)
      ? cloudMessage(project.error)
      : null) ??
    (subject?.type !== 'topic' && scripts.error && !scripts.data
      ? cloudMessage(scripts.error)
      : null) ??
    (subject?.type !== 'topic' ? calendar.error : null) ??
    research.error;
  const retry = (): void => {
    void project.refetch();
    void hooks.refetch();
    void scripts.refetch();
    calendar.retry();
    research.retry();
  };
  // Only used when something failed, so it needn't be the same every time.
  const retryRef = useRef(retry);
  retryRef.current = retry;

  return useMemo((): OpenWork => {
    if (!subject) return { state: 'none' };
    if (problem) {
      return {
        state: 'failed',
        message: problem,
        retry: () => retryRef.current(),
      };
    }
    if (isLoading) return { state: 'loading' };
    if (!found) return { state: 'missing' };
    const work: AskWork = {
      subject,
      project: project.data ?? null,
      finalHook,
      script,
      sources: research.sources,
      entries,
    };
    return {
      state: 'ready',
      work,
      context: buildAskContext(work, { zone, today }),
      places,
      research,
    };
  }, [
    subject,
    problem,
    isLoading,
    found,
    project.data,
    finalHook,
    script,
    research,
    entries,
    zone,
    today,
    places,
  ]);
}
