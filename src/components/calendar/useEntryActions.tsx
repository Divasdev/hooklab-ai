import {
  BarChart3,
  CalendarArrowDown,
  CalendarArrowUp,
  CalendarClock,
  CalendarMinus,
  Clapperboard,
  FileText,
  FolderOpen,
  Pencil,
  Scissors,
  Send,
  Trash2,
} from 'lucide-react';

import {
  filmPath,
  postPath,
  projectPath,
  scriptsPath,
} from '../../config/routes';
import { useAccountId, useTeamId } from '../../hooks/useAccountData';
import type { Calendar } from '../../hooks/useCalendar';
import { useLocalStore } from '../../hooks/useLocalStore';
import { useProjectActions, useProjects } from '../../hooks/useProjects';
import { cloudMessage } from '../../services/cloud';
import type { EntryChange, EntryStatus, PlanEntry } from '../../types/calendar';
import type { ProjectRef, ProjectStatus } from '../../types/projects';
import { defaultsStore } from '../../utils/creatorDna';
import { addDays, formatDay } from '../../utils/dates';
import type { OpenCreate } from '../../utils/handoff';
import { ideaToScript, missingDetail, scriptFromIdea } from '../../utils/ideas';
import { moveTo, placeOf } from '../../utils/planEntries';
import { resultsPath } from '../../utils/resultsPath';
import type { OpenScript } from '../../utils/scripts';
import { showToast } from '../../utils/toast';
import { profileStore } from '../../utils/workspace';
import type { MenuItem } from '../ui/Menu';

/** How far a video is says the same about its project. */
const projectSteps: Partial<
  Record<EntryStatus, { status: ProjectStatus; done: ProjectStatus[] }>
> = {
  filmed: { status: 'recorded', done: ['recorded', 'published'] },
  posted: { status: 'published', done: ['published'] },
};

const statusMessages: Record<EntryStatus, string> = {
  draft: 'It is a draft now.',
  todo: 'Marked as still to film.',
  filmed: 'Marked as filmed.',
  posted: 'Marked as posted.',
};

export interface EntryActions {
  projectOf: (entry: PlanEntry) => ProjectRef | undefined;
  /** Saves in one go, then says where the video went, with a way back. */
  save: (entry: PlanEntry, change: EntryChange) => void;
  setStatus: (entry: PlanEntry, status: EntryStatus) => void;
  /** Moves the day it is posted, or the day it is filmed, with a way back. */
  move: (entry: PlanEntry, day: string | null, what?: 'post' | 'film') => void;
  /** Hooks, script, filming and posting, as links and buttons. */
  work: (entry: PlanEntry) => MenuItem[];
  menu: (entry: PlanEntry, edit: () => void) => MenuItem[];
}

/** What can be done with a planned video, the same in every view. */
export const useEntryActions = (
  calendar: Calendar,
  zone: string,
  today: string,
  onCreate: OpenCreate,
  onScript: OpenScript,
): EntryActions => {
  const hasAccount = useAccountId() !== '';
  const teamId = useTeamId();
  const profile = useLocalStore(profileStore);
  const defaults = useLocalStore(defaultsStore);
  const { data: projects } = useProjects();
  const { update } = useProjectActions();
  const platform = defaults?.platform ?? profile?.platform ?? 'Instagram Reels';
  const language = defaults?.language ?? profile?.language ?? 'English';

  const findProject = (entry: PlanEntry) =>
    projects?.find(({ id }) => id === entry.projectId);
  const projectOf = (entry: PlanEntry): ProjectRef | undefined => {
    const project = findProject(entry);
    return project && { id: project.id, title: project.title };
  };

  /** What to say about a change that takes a video somewhere else. */
  const describe = (entry: PlanEntry, change: EntryChange): string => {
    const before = placeOf(entry, zone).day;
    const { day } = placeOf({ ...entry, ...change }, zone);
    if (day !== before) {
      return day === null
        ? `"${entry.title}" has no day now.`
        : `${before === null ? 'Planned for' : 'Moved to'} ${formatDay(day)}.`;
    }
    if (change.filmDay !== undefined && change.filmDay !== entry.filmDay) {
      return change.filmDay === null
        ? 'It has no filming day now.'
        : `Filming ${entry.filmDay === null ? 'planned for' : 'moved to'} ${formatDay(change.filmDay)}.`;
    }
    return change.status && change.status !== entry.status
      ? statusMessages[change.status]
      : '';
  };

  const save = (entry: PlanEntry, change: EntryChange): void => {
    const message = describe(entry, change);
    const back = Object.fromEntries(
      Object.keys(change).map((name) => [name, entry[name as keyof PlanEntry]]),
    ) as EntryChange;
    void calendar.change(entry.id, change).then((done) => {
      if (!done) return;
      const project = findProject({ ...entry, ...change });
      const step =
        change.status && change.status !== entry.status
          ? projectSteps[change.status]
          : undefined;
      if (project && step && !step.done.includes(project.status)) {
        showToast(statusMessages[change.status ?? entry.status], {
          action: {
            label: 'Mark the project too',
            run: () =>
              update.mutate(
                { id: project.id, change: { status: step.status } },
                {
                  onError: (error) =>
                    showToast(cloudMessage(error), { tone: 'problem' }),
                },
              ),
          },
        });
      } else if (message) {
        showToast(message, {
          action: {
            label: 'Undo',
            run: () => void calendar.change(entry.id, back),
          },
        });
      }
    });
  };

  const setStatus = (entry: PlanEntry, status: EntryStatus): void => {
    if (entry.status !== status) save(entry, { status });
  };

  const move = (
    entry: PlanEntry,
    day: string | null,
    what: 'post' | 'film' = 'post',
  ): void => {
    const before = what === 'film' ? entry.filmDay : placeOf(entry, zone).day;
    if (before === day) return;
    save(entry, what === 'film' ? { filmDay: day } : moveTo(entry, day, zone));
  };

  const work = (entry: PlanEntry): MenuItem[] => {
    const { idea, scriptId } = entry;
    const project = projectOf(entry);
    const settings = {
      platform: entry.platform ?? idea?.platform ?? platform,
      language: idea?.language ?? language,
      project,
    };
    return [
      {
        label: 'Write hooks',
        Icon: Scissors,
        onSelect: () =>
          onCreate({
            kind: 'write',
            script: idea
              ? ideaToScript({ ...idea, title: entry.title })
              : [entry.title, entry.notes].filter(Boolean).join('\n'),
            fillIn: (idea && missingDetail(idea)) || undefined,
            ...settings,
          }),
      },
      ...(scriptId
        ? [
            {
              label: 'Open script',
              Icon: FileText,
              to: scriptsPath(hasAccount, scriptId),
            },
            {
              label: 'Plan the filming',
              Icon: Clapperboard,
              to: filmPath(hasAccount, scriptId),
            },
            {
              label: 'Post texts',
              Icon: Send,
              to: postPath(hasAccount, scriptId),
            },
          ]
        : [
            {
              label: 'Write script',
              Icon: FileText,
              onSelect: () =>
                onScript({
                  ...(idea
                    ? scriptFromIdea(
                        { ...idea, platform: settings.platform },
                        settings,
                      )
                    : { idea: entry.notes || entry.title, ...settings }),
                  title: entry.title,
                  goal: entry.purpose ?? idea?.goal,
                  entryId: entry.id,
                }),
            },
          ]),
    ];
  };

  const menu = (entry: PlanEntry, edit: () => void): MenuItem[] => {
    const { day } = placeOf(entry, zone);
    const project = projectOf(entry);
    const step = (count: number) => () =>
      move(entry, addDays(day ?? today, count));
    return [
      { label: 'Edit', Icon: Pencil, onSelect: edit },
      ...(day
        ? [
            {
              label: 'A day earlier',
              Icon: CalendarArrowUp,
              onSelect: step(-1),
            },
            {
              label: 'A day later',
              Icon: CalendarArrowDown,
              onSelect: step(1),
            },
            { label: 'A week later', Icon: CalendarClock, onSelect: step(7) },
            {
              label: 'Take off the day',
              Icon: CalendarMinus,
              onSelect: () => move(entry, null),
            },
          ]
        : [
            { label: 'Post it today', Icon: CalendarClock, onSelect: step(0) },
            {
              label: 'Post it tomorrow',
              Icon: CalendarArrowDown,
              onSelect: step(1),
            },
          ]),
      ...work(entry),
      ...(entry.status === 'posted' && !teamId
        ? [
            {
              label: 'Add its results',
              Icon: BarChart3,
              to: resultsPath('videos', {
                from: { kind: 'entry' as const, id: entry.id },
              }),
            },
          ]
        : []),
      ...(project
        ? [
            {
              label: 'Open its project',
              Icon: FolderOpen,
              to: projectPath(project.id),
            },
          ]
        : []),
      {
        label: 'Delete',
        Icon: Trash2,
        tone: 'danger' as const,
        onSelect: () => void calendar.remove(entry),
      },
    ];
  };

  return { projectOf, save, setStatus, move, work, menu };
};
