import { ArrowLeft, MoreHorizontal, Star } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { StatusBadge } from '../components/projects/StatusBadge';
import { useProjectMenu } from '../components/projects/useProjectMenu';
import { ProjectResearch } from '../components/research/ProjectResearch';
import { ScriptItem } from '../components/scripts/ScriptList';
import {
  plainIconButton,
  quietButton,
  sectionTitle,
} from '../components/styles';
import { ActivityList } from '../components/team/ActivityList';
import { Assignments } from '../components/team/Assignments';
import { Comments } from '../components/team/Comments';
import { LoadProblem } from '../components/team/LoadProblem';
import { Menu } from '../components/ui/Menu';
import { SkeletonRows } from '../components/ui/Skeleton';
import { contentTypeLabels } from '../data/projects';
import { usePageMeta } from '../hooks/usePageMeta';
import { useProjectHooks } from '../hooks/useProjects';
import { useScripts } from '../hooks/useScripts';
import type { Project } from '../types/projects';
import { describeTime } from '../utils/projects';

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="min-w-0">
      <h2 className={`${sectionTitle} mb-2`}>{title}</h2>
      {children}
    </section>
  );
}
const none = 'text-sm leading-6 text-secondary';
const text =
  'max-w-[68ch] whitespace-pre-wrap break-words text-sm leading-6 text-primary';

/** A project for someone who reads and comments. Nothing here can be changed. */
export function ProjectReader({ project }: { project: Project }) {
  const hooks = useProjectHooks(project.id);
  const scripts = useScripts();
  const { items, dialog } = useProjectMenu(project);
  usePageMeta(`${project.title} – HookLab.AI`, '/app');
  const own = scripts.data?.filter(({ projectId }) => projectId === project.id);

  return (
    <div>
      <Link to="/projects" className={`${quietButton} -mx-2 -mt-2 mb-1`}>
        <ArrowLeft size={16} aria-hidden="true" />
        Projects
      </Link>
      <header className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="break-words font-display text-[1.75rem] font-semibold leading-tight tracking-[-0.01em] text-primary">
            {project.title}
          </h1>
          {project.description ? (
            <p className="mt-1.5 max-w-[65ch] break-words text-sm leading-6 text-secondary">
              {project.description}
            </p>
          ) : null}
          <p className="mt-1.5 text-sm leading-6 text-secondary">
            {project.platform} · {contentTypeLabels[project.contentType]} ·
            Updated {describeTime(project.updatedAt)}
          </p>
          <div className="mt-2">
            <StatusBadge project={project} />
          </div>
        </div>
        <Menu
          label="More actions"
          items={items}
          buttonClassName={plainIconButton}
        >
          <MoreHorizontal size={18} aria-hidden="true" />
        </Menu>
      </header>

      <div className="mt-8 grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-10">
          <Part title="Script">
            {scripts.isPending ? (
              <SkeletonRows rows={1} label="Loading the script" />
            ) : !own ? (
              <LoadProblem query={scripts} />
            ) : own.length === 0 ? (
              <p className={none}>No script yet.</p>
            ) : (
              <ul className="divide-y divide-white/10">
                {own.map((script) => (
                  <ScriptItem key={script.id} script={script} />
                ))}
              </ul>
            )}
          </Part>
          <Part title="Hooks">
            {hooks.isPending ? (
              <SkeletonRows label="Loading the hooks" />
            ) : !hooks.data ? (
              <LoadProblem query={hooks} />
            ) : hooks.data.length === 0 ? (
              <p className={none}>No hooks yet.</p>
            ) : (
              <ul className="divide-y divide-white/10">
                {[...hooks.data]
                  .sort((a, b) => Number(b.isSelected) - Number(a.isSelected))
                  .map((hook) => (
                    <li key={hook.id} className="py-3.5">
                      {hook.isSelected ? (
                        <p className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-amber">
                          <Star
                            size={14}
                            aria-hidden="true"
                            className="fill-amber"
                          />
                          Final hook
                        </p>
                      ) : null}
                      <p className="break-words text-base font-medium leading-7 text-primary">
                        {hook.text}
                      </p>
                      <p className="text-xs leading-5 text-secondary">
                        {hook.framework} · {hook.platform}
                      </p>
                    </li>
                  ))}
              </ul>
            )}
          </Part>
          <ProjectResearch project={project} readOnly />
          <Comments target={{ projectId: project.id }} />
        </div>
        <aside className="min-w-0 space-y-9">
          <Assignments projectId={project.id} />
          <Part title="Video idea">
            <p className={project.originalIdea ? text : none}>
              {project.originalIdea || 'Nothing written yet.'}
            </p>
          </Part>
          {project.notes ? (
            <Part title="Notes">
              <p className={text}>{project.notes}</p>
            </Part>
          ) : null}
          <Part title="Activity">
            <ActivityList projectId={project.id} />
          </Part>
        </aside>
      </div>
      {dialog}
    </div>
  );
}
