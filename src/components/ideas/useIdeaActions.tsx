import {
  CalendarCheck,
  CalendarPlus,
  FolderOpen,
  FolderPlus,
  FolderSymlink,
  Pencil,
} from 'lucide-react';
import { useCallback, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

import { entryPath, projectPath } from '../../config/routes';
import { useAccountId } from '../../hooks/useAccountData';
import {
  useCalendar,
  useCalendarZone,
  useToday,
} from '../../hooks/useCalendar';
import { useLocalStore } from '../../hooks/useLocalStore';
import { useProjectActions, useProjects } from '../../hooks/useProjects';
import { useSavedIdeas, type SavedIdeas } from '../../hooks/useSavedIdeas';
import { cloudMessage } from '../../services/cloud';
import type { PlanEntry } from '../../types/calendar';
import type { ProjectRef } from '../../types/projects';
import type { VideoIdea } from '../../types/studio';
import { defaultsStore } from '../../utils/creatorDna';
import type { OpenCreate } from '../../utils/handoff';
import {
  editIdea,
  ideaToScript,
  missingDetail,
  projectFromIdea,
  scriptFromIdea,
  swapIdea,
  type IdeaFields,
} from '../../utils/ideas';
import { createId } from '../../utils/localStore';
import type { OpenScript } from '../../utils/scripts';
import { showToast } from '../../utils/toast';
import { candidateFromIdea } from '../../utils/weekBuilder';
import { profileStore, type KnownIdea } from '../../utils/workspace';
import { EntryDialog } from '../calendar/EntryDialog';
import { ProjectPicker } from '../projects/ProjectPicker';
import type { MenuItem } from '../ui/Menu';
import { IdeaDialog } from './IdeaDialog';

interface IdeaActions {
  saved: SavedIdeas;
  /** The project an idea was put in. */
  projectOf: (idea: VideoIdea) => ProjectRef | undefined;
  writeHooks: (idea: VideoIdea) => void;
  writeScript: (idea: VideoIdea) => void;
  toggleSaved: (idea: KnownIdea) => void;
  startOwn: () => void;
  menu: (idea: KnownIdea) => MenuItem[];
  /** The dialogs these open; goes anywhere on the page. */
  dialogs: ReactNode;
}

/** What an idea can become, the same on every page that shows ideas. */
export const useIdeaActions = (
  onCreate: OpenCreate,
  onScript: OpenScript,
): IdeaActions => {
  const navigate = useNavigate();
  const hasAccount = useAccountId() !== '';
  const profile = useLocalStore(profileStore);
  const defaults = useLocalStore(defaultsStore);
  const saved = useSavedIdeas();
  const { data: projects } = useProjects();
  const { createFrom } = useProjectActions();
  const calendar = useCalendar();
  const { zone } = useCalendarZone();
  const today = useToday(zone);
  const [editing, setEditing] = useState<KnownIdea | 'new' | null>(null);
  const [placing, setPlacing] = useState<KnownIdea | null>(null);
  const [planning, setPlanning] = useState<PlanEntry | null>(null);
  const closeEditor = useCallback(() => setEditing(null), []);
  const closePicker = useCallback(() => setPlacing(null), []);
  const closePlanning = useCallback(() => setPlanning(null), []);

  const platform = defaults?.platform ?? profile?.platform ?? 'Instagram Reels';
  const language = defaults?.language ?? profile?.language ?? 'English';

  const projectOf = (idea: VideoIdea): ProjectRef | undefined => {
    const id = saved.find(idea)?.projectId;
    const project = id ? projects?.find((item) => item.id === id) : undefined;
    return project && { id: project.id, title: project.title };
  };

  const startProject = async (idea: KnownIdea): Promise<void> => {
    if (createFrom.isPending) return;
    // The saved copy decides, so the same idea on two pages is one project.
    const kept = saved.find(idea) ?? idea;
    try {
      const project = await createFrom.mutateAsync({
        fields: projectFromIdea(kept, platform),
        originId: kept.id,
      });
      await saved.save(kept, { projectId: project.id });
      void navigate(projectPath(project.id));
    } catch (error) {
      showToast(cloudMessage(error), { tone: 'problem' });
    }
  };

  const place = async (idea: KnownIdea, project: ProjectRef): Promise<void> => {
    const kept = saved.find(idea) ?? idea;
    if (!(await saved.save(kept, { projectId: project.id }))) return;
    showToast(`Added to "${project.title}".`, {
      action: {
        label: 'Open project',
        run: () => void navigate(projectPath(project.id)),
      },
    });
  };

  /** By the idea, or by the project it became: that is the same video. */
  const plannedAs = (idea: KnownIdea): PlanEntry | undefined => {
    const id = saved.find(idea)?.id ?? idea.id;
    const project = projectOf(idea);
    return calendar.entries.find(
      (entry) =>
        entry.idea?.id === id ||
        (project !== undefined && entry.projectId === project.id),
    );
  };

  const plan = (idea: KnownIdea): void => {
    const kept = saved.find(idea) ?? idea;
    setPlanning({
      ...candidateFromIdea(kept, 'idea', kept.id).entry,
      projectId: projectOf(idea)?.id ?? null,
    });
  };

  const keep = async (fields: IdeaFields): Promise<void> => {
    if (editing === 'new') {
      const done = await saved.save({ ...fields, id: createId() });
      if (!done) return;
      showToast('Idea saved.', {
        action: {
          label: 'See it',
          run: () => void navigate('/app/library?tab=ideas'),
        },
      });
    } else if (editing) {
      const kept = saved.find(editing);
      swapIdea(editing.id, editIdea(editing, fields));
      if (kept) await saved.save(editIdea(kept, fields));
    }
  };

  return {
    saved,
    projectOf,
    writeHooks: (idea) =>
      onCreate({
        kind: 'write',
        script: ideaToScript(idea),
        fillIn: missingDetail(idea) || undefined,
        platform: idea.platform ?? platform,
        language: idea.language ?? language,
        project: projectOf(idea),
      }),
    writeScript: (idea) =>
      onScript(
        scriptFromIdea(idea, { platform, language, project: projectOf(idea) }),
      ),
    toggleSaved: (idea) => {
      const kept = saved.find(idea);
      if (kept) void saved.remove(kept);
      else void saved.save(idea);
    },
    startOwn: () => setEditing('new'),
    menu: (idea) => {
      const project = projectOf(idea);
      const planned = plannedAs(idea);
      return [
        { label: 'Edit', Icon: Pencil, onSelect: () => setEditing(idea) },
        ...(planned
          ? [
              {
                label: 'See it in your plan',
                Icon: CalendarCheck,
                to: entryPath(planned.id),
              },
            ]
          : // Not knowing what is planned, it could be planned a second time.
            calendar.loading || calendar.error
            ? []
            : [
                {
                  label: 'Plan a day',
                  Icon: CalendarPlus,
                  onSelect: () => plan(idea),
                },
              ]),
        ...(!hasAccount
          ? []
          : project
            ? [
                {
                  label: 'Open its project',
                  Icon: FolderOpen,
                  to: projectPath(project.id),
                },
                {
                  label: 'Move to another project',
                  Icon: FolderSymlink,
                  onSelect: () => setPlacing(idea),
                },
              ]
            : [
                {
                  label: 'Start a project from it',
                  Icon: FolderPlus,
                  onSelect: () => void startProject(idea),
                },
                {
                  label: 'Add to a project',
                  Icon: FolderSymlink,
                  onSelect: () => setPlacing(idea),
                },
              ]),
      ];
    },
    dialogs: (
      <>
        {editing ? (
          <IdeaDialog
            idea={editing === 'new' ? undefined : editing}
            onClose={closeEditor}
            onSave={(fields) => {
              closeEditor();
              void keep(fields);
            }}
          />
        ) : null}
        {planning ? (
          <EntryDialog
            entry={planning}
            isNew
            zone={zone}
            today={today}
            onClose={closePlanning}
            onSave={(entry, change) =>
              void calendar.add({ ...entry, ...change }).then((done) => {
                if (!done) return;
                showToast('It is in your plan.', {
                  action: {
                    label: 'Open the plan',
                    run: () => void navigate(entryPath(entry.id)),
                  },
                });
              })
            }
          />
        ) : null}
        {placing ? (
          <ProjectPicker
            title="Add this idea to a project"
            newProject={{
              originalIdea: ideaToScript(placing),
              platform: placing.platform ?? platform,
            }}
            onClose={closePicker}
            onPick={(project) => {
              closePicker();
              void place(placing, project);
            }}
          />
        ) : null}
      </>
    ),
  };
};
