import { MoreHorizontal, Star } from 'lucide-react';
import { Link } from 'react-router-dom';

import { projectPath } from '../../config/routes';
import { contentTypeLabels } from '../../data/projects';
import type { Project } from '../../types/projects';
import { describeTime } from '../../utils/projects';
import { iconButton } from '../styles';
import { Menu } from '../ui/Menu';
import { StatusBadge } from './StatusBadge';
import { useProjectMenu } from './useProjectMenu';

interface ProjectItemProps {
  project: Project;
  finalHook?: string;
  view: 'grid' | 'list';
}

/** One project in the list. The whole surface opens it. */
export function ProjectItem({ project, finalHook, view }: ProjectItemProps) {
  const { items, dialog } = useProjectMenu(project);
  const isGrid = view === 'grid';

  const title = (
    <h2 className="min-w-0">
      <Link
        to={projectPath(project.id)}
        className="line-clamp-2 break-words text-base font-semibold leading-snug text-primary outline-none transition-colors after:absolute after:inset-0 after:rounded-lg group-hover:text-cyan focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-amber"
      >
        {project.title}
      </Link>
    </h2>
  );
  const line = finalHook || project.originalIdea || project.description;
  const favorite = project.isFavorite ? (
    <Star
      size={14}
      role="img"
      aria-label="Favourite"
      className="shrink-0 fill-amber text-amber"
    />
  ) : null;
  const menu = (
    <div className="relative z-10">
      <Menu
        label={`Actions for ${project.title}`}
        items={items}
        buttonClassName={`${iconButton} border-transparent`}
      >
        <MoreHorizontal size={18} aria-hidden="true" />
      </Menu>
    </div>
  );
  const details = (
    <p className="text-xs leading-5 text-secondary">
      {project.platform} · {contentTypeLabels[project.contentType]} · Updated{' '}
      {describeTime(project.updatedAt)}
    </p>
  );

  // focus-within lifts the open menu over the next item.
  return (
    <li
      className={`group relative focus-within:z-20 ${
        isGrid
          ? 'flex min-w-0 flex-col rounded-lg border border-white/10 bg-surface p-4 transition-colors hover:border-white/25'
          : 'flex items-center gap-x-5 gap-y-1 py-3'
      }`}
    >
      {isGrid ? (
        <>
          <div className="flex items-start gap-2">
            <div className="flex min-w-0 flex-1 items-start gap-2 pt-1.5">
              {favorite ? <span className="mt-1">{favorite}</span> : null}
              {title}
            </div>
            <div className="-mr-2 -mt-1">{menu}</div>
          </div>
          <p className="mb-4 mt-1.5 line-clamp-3 break-words text-sm leading-6 text-secondary">
            {finalHook ? `“${finalHook}”` : line || 'No idea written yet.'}
          </p>
          <div className="mt-auto space-y-1.5">
            <StatusBadge project={project} />
            {details}
          </div>
        </>
      ) : (
        <>
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-2">
              {favorite}
              {title}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="lg:hidden">
                <StatusBadge project={project} />
              </span>
              {details}
            </div>
          </div>
          <div className="hidden w-40 shrink-0 lg:block">
            <StatusBadge project={project} />
          </div>
          {menu}
        </>
      )}
      {dialog}
    </li>
  );
}
