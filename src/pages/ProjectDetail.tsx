import {
  ArrowLeft,
  MoreHorizontal,
  Pencil,
  Scissors,
  Star,
} from 'lucide-react';
import { useCallback, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { PutOnCalendar } from '../components/calendar/PutOnCalendar';
import { ProjectDeal } from '../components/deals/ProjectDeal';
import { Notice } from '../components/Notice';
import { AutosaveField } from '../components/projects/AutosaveField';
import { EditableTitle } from '../components/projects/EditableTitle';
import ProjectDialog from '../components/projects/ProjectDialog';
import { NextStepButton } from '../components/projects/NextStepButton';
import { ProjectHooks } from '../components/projects/ProjectHooks';
import { ProjectIdeas } from '../components/projects/ProjectIdeas';
import { ProjectScripts } from '../components/projects/ProjectScripts';
import { useProjectMenu } from '../components/projects/useProjectMenu';
import { ProjectResearch } from '../components/research/ProjectResearch';
import { ActivityList } from '../components/team/ActivityList';
import { Assignments } from '../components/team/Assignments';
import { ClientLinks } from '../components/team/ClientLinks';
import { Comments } from '../components/team/Comments';
import { OtherWorkspace } from '../components/team/OtherWorkspace';
import { ProjectCreator } from '../components/team/ProjectCreator';
import {
  field,
  plainIconButton,
  primaryButton,
  quietButton,
  secondaryButton,
  sectionTitle,
} from '../components/styles';
import { Field } from '../components/ui/Field';
import { Menu } from '../components/ui/Menu';
import { Skeleton } from '../components/ui/Skeleton';
import { projectPath } from '../config/routes';
import { contentTypeLabels, statusLabels } from '../data/projects';
import { useTeamId } from '../hooks/useAccountData';
import { usePageMeta } from '../hooks/usePageMeta';
import {
  useProject,
  useProjectActions,
  useProjectHooks,
} from '../hooks/useProjects';
import { useScripts } from '../hooks/useScripts';
import { useCan } from '../hooks/useTeams';
import { CloudError, cloudMessage } from '../services/cloud';
import {
  projectLimits,
  projectStatuses,
  type Project,
  type ProjectChange,
  type ProjectTexts,
  type ProjectStatus,
} from '../types/projects';
import type { OpenCreate } from '../utils/handoff';
import { nextStep } from '../utils/projectStep';
import { describeTime, projectHandoff } from '../utils/projects';
import { scriptFromProject, type OpenScript } from '../utils/scripts';
import { showToast } from '../utils/toast';
import { ProjectReader } from './ProjectReader';

const backLink = (
  <Link to="/projects" className={`${quietButton} -mx-2 -mt-2 mb-1`}>
    <ArrowLeft size={16} aria-hidden="true" />
    Projects
  </Link>
);

function ProjectView({
  project,
  onCreate,
  onScript,
}: {
  project: Project;
  onCreate: OpenCreate;
  onScript: OpenScript;
}) {
  const navigate = useNavigate();
  const { update } = useProjectActions();
  const [editing, setEditing] = useState(false);
  const closeEditor = useCallback(() => setEditing(false), []);
  const { items, dialog, toggleFavorite } = useProjectMenu(
    project,
    () => void navigate('/projects', { replace: true }),
  );
  usePageMeta(`${project.title} – HookLab.AI`, '/app');

  const save = (change: ProjectChange, seen?: ProjectTexts): Promise<Project> =>
    update.mutateAsync({ id: project.id, change, seen });
  const saveNow = (change: ProjectChange): void =>
    void save(change).catch((error: unknown) =>
      showToast(cloudMessage(error), { tone: 'problem' }),
    );

  const scripts = useScripts();
  const hooks = useProjectHooks(project.id);
  const finalHook =
    hooks.data?.find(({ isSelected }) => isSelected)?.text ?? '';
  // Not before both are known, or the button would change under a finger.
  const step =
    scripts.isPending || hooks.isPending
      ? null
      : nextStep(project, scripts.data ?? [], finalHook);

  return (
    <div>
      {backLink}
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
        <div className="min-w-0 flex-1 basis-72">
          <EditableTitle
            title={project.title}
            onSave={(title) => saveNow({ title })}
          />
          {project.description ? (
            <p className="mt-1.5 max-w-[65ch] break-words text-sm leading-6 text-secondary">
              {project.description}
            </p>
          ) : null}
          <p className="mt-1.5 text-sm leading-6 text-secondary">
            {project.platform} · {contentTypeLabels[project.contentType]} ·
            Updated {describeTime(project.updatedAt)}
          </p>
          <ProjectDeal projectId={project.id} />
        </div>
        <div className="flex items-center gap-1">
          {step ? (
            <NextStepButton
              {...{ project, step, finalHook, onCreate, onScript }}
              className={primaryButton}
            />
          ) : (
            <Skeleton className="h-11 w-40" />
          )}
          <button
            type="button"
            aria-label="Favourite"
            aria-pressed={project.isFavorite}
            title="Favourite"
            onClick={toggleFavorite}
            className={`${plainIconButton} ml-1`}
          >
            <Star
              size={18}
              aria-hidden="true"
              className={project.isFavorite ? 'fill-amber text-amber' : ''}
            />
          </button>
          <Menu
            label="More actions"
            buttonClassName={plainIconButton}
            items={[
              {
                label: 'Edit details',
                Icon: Pencil,
                onSelect: () => setEditing(true),
              },
              // The star next to this menu already does the first one.
              ...items.slice(1),
            ]}
          >
            <MoreHorizontal size={18} aria-hidden="true" />
          </Menu>
        </div>
      </header>

      {project.archivedAt ? (
        <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg bg-surface-elevated px-4 py-2 text-sm text-secondary">
          This project is archived, so it is hidden from your list.
          <button
            type="button"
            onClick={() => saveNow({ archivedAt: null })}
            className={quietButton}
          >
            Restore it
          </button>
        </div>
      ) : null}

      <div className="mt-8 grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-10">
          {project.teamId ? <Assignments projectId={project.id} /> : null}
          <ProjectScripts
            projectId={project.id}
            onNew={
              // The button at the top is already this one.
              step?.kind === 'script'
                ? undefined
                : (hook) => onScript(scriptFromProject(project, hook))
            }
          />
          <section aria-labelledby="project-hooks" className="min-w-0">
            <div className="mb-1 flex flex-wrap items-center justify-between gap-x-4">
              <h2 id="project-hooks" className={sectionTitle}>
                Hooks
              </h2>
              {step && step.kind !== 'hooks' ? (
                <button
                  type="button"
                  onClick={() => onCreate(projectHandoff(project))}
                  className={quietButton}
                >
                  <Scissors size={16} aria-hidden="true" />
                  Generate hooks
                </button>
              ) : null}
            </div>
            <ProjectHooks
              projectId={project.id}
              empty={
                <div className="max-w-md py-3">
                  <p className="text-sm leading-6 text-secondary">
                    No hooks yet. Write some from the idea, then add the ones
                    you like to this project and pick the one you'll film.
                  </p>
                </div>
              }
            />
          </section>
          <ProjectIdeas
            projectId={project.id}
            onCreate={onCreate}
            onScript={onScript}
          />
          <ProjectResearch project={project} />
          {project.teamId ? (
            <Comments target={{ projectId: project.id }} />
          ) : null}
        </div>

        <section
          aria-label="Idea, progress and notes"
          className="min-w-0 space-y-6 lg:row-start-1 lg:[grid-column:2]"
        >
          <Field label="Status">
            {(control) => (
              <select
                {...control}
                value={project.status}
                onChange={(event) =>
                  saveNow({ status: event.target.value as ProjectStatus })
                }
                className={field}
              >
                {projectStatuses.map((status) => (
                  <option key={status} value={status}>
                    {statusLabels[status]}
                  </option>
                ))}
              </select>
            )}
          </Field>
          {project.teamId ? (
            <ProjectCreator project={project} onChange={saveNow} />
          ) : null}
          <PutOnCalendar
            fields={{
              title: project.title,
              projectId: project.id,
              platform: project.platform,
            }}
            className={`${secondaryButton} w-full`}
          />
          <AutosaveField
            label="Video idea"
            placeholder="What happens in the video, and what is it for?"
            hint="Hooks are written from this."
            initial={project.originalIdea}
            rows={6}
            max={projectLimits.idea}
            onSave={async (originalIdea, seen) =>
              (await save({ originalIdea }, { originalIdea: seen }))
                .originalIdea
            }
          />
          <AutosaveField
            label="Notes"
            placeholder="Locations, props, who to ask"
            initial={project.notes}
            rows={5}
            max={projectLimits.notes}
            onSave={async (notes, seen) =>
              (await save({ notes }, { notes: seen })).notes
            }
          />
          {project.teamId ? (
            <>
              <ClientLinks target={{ projectId: project.id }} />
              <section aria-labelledby="project-activity">
                <h2 id="project-activity" className={`${sectionTitle} mb-2`}>
                  Activity
                </h2>
                <ActivityList projectId={project.id} />
              </section>
            </>
          ) : null}
        </section>
      </div>

      {editing ? (
        <ProjectDialog
          project={project}
          onClose={closeEditor}
          onSaved={closeEditor}
        />
      ) : null}
      {dialog}
    </div>
  );
}

export default function ProjectDetail({
  projectId,
  onCreate,
  onScript,
}: {
  projectId: string;
  onCreate: OpenCreate;
  onScript: OpenScript;
}) {
  const { data, error, isFetching, refetch } = useProject(projectId);
  const teamId = useTeamId();
  const canWrite = useCan()('work.write');

  if (data && data.teamId !== teamId) {
    return <OtherWorkspace teamId={data.teamId} to={projectPath(data.id)} />;
  }
  if (data && !canWrite) return <ProjectReader project={data} />;
  if (data) {
    return (
      <ProjectView project={data} onCreate={onCreate} onScript={onScript} />
    );
  }
  if (!error) {
    return (
      <div role="status">
        <span className="sr-only">Loading the project</span>
        <Skeleton className="h-8 w-72 max-w-full" />
        <Skeleton className="mt-3 h-4 w-52" />
        <Skeleton className="mt-10 h-24 w-full max-w-2xl" />
      </div>
    );
  }
  const isMissing = error instanceof CloudError && error.problem === 'missing';
  return (
    <div>
      {backLink}
      <h1 className="mb-4 font-display text-[1.75rem] font-semibold leading-tight text-primary">
        {isMissing ? 'Project not found' : 'Project'}
      </h1>
      {isMissing ? (
        <>
          <p className="max-w-[60ch] text-sm leading-6 text-secondary">
            It may have been deleted, or it belongs to another account.
          </p>
          <Link to="/projects" className={`${secondaryButton} mt-4`}>
            See your projects
          </Link>
        </>
      ) : (
        <Notice
          action={
            <button
              type="button"
              disabled={isFetching}
              onClick={() => void refetch()}
              className={quietButton}
            >
              {isFetching ? 'Trying…' : 'Try again'}
            </button>
          }
        >
          {cloudMessage(error)}
        </Notice>
      )}
    </div>
  );
}
