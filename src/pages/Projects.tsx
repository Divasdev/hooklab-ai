import { LayoutGrid, List, Plus } from 'lucide-react';
import { useState } from 'react';

import { EmptyState } from '../components/EmptyState';
import { Notice } from '../components/Notice';
import { PageHeader } from '../components/PageHeader';
import { ProjectItem } from '../components/projects/ProjectItem';
import { field, primaryButton, quietButton } from '../components/styles';
import { SkeletonRows } from '../components/ui/Skeleton';
import { statusLabels } from '../data/projects';
import { useFinalHooks, useProjects } from '../hooks/useProjects';
import { useLocalStore } from '../hooks/useLocalStore';
import { useCan } from '../hooks/useTeams';
import { cloudMessage } from '../services/cloud';
import { platforms, type Platform } from '../types/hooks';
import { projectStatuses, type ProjectStatus } from '../types/projects';
import { createLocalStore } from '../utils/localStore';

const viewStore = createLocalStore(
  'hooklab_projects_view',
  (value): 'grid' | 'list' => (value === 'list' ? 'list' : 'grid'),
  { everywhere: true },
);

type Show = ProjectStatus | 'favorites' | 'archived' | '';

export default function Projects({
  onNewProject,
}: {
  onNewProject: () => void;
}) {
  const { data, error, isPending, isFetching, refetch } = useProjects();
  const { data: finalHooks } = useFinalHooks();
  const view = useLocalStore(viewStore);
  const canWrite = useCan()('work.write');
  const [query, setQuery] = useState('');
  const [platform, setPlatform] = useState<Platform | ''>('');
  const [show, setShow] = useState<Show>('');

  const words = query.trim().toLocaleLowerCase();
  const visible = (data ?? []).filter(
    (project) =>
      Boolean(project.archivedAt) === (show === 'archived') &&
      (show === '' ||
        show === 'archived' ||
        (show === 'favorites'
          ? project.isFavorite
          : project.status === show)) &&
      (!platform || project.platform === platform) &&
      `${project.title} ${project.description} ${project.originalIdea}`
        .toLocaleLowerCase()
        .includes(words),
  );
  const isFiltered = Boolean(words || platform || show);
  const archived = data?.filter((project) => project.archivedAt).length ?? 0;

  const newButton = canWrite ? (
    <button
      type="button"
      onClick={() => onNewProject()}
      className={primaryButton}
    >
      <Plus size={17} aria-hidden="true" />
      New project
    </button>
  ) : null;

  return (
    <div>
      <PageHeader
        title="Projects"
        action={data && data.length > 0 ? newButton : null}
      >
        One project is one video, from the first idea to the posted clip.
      </PageHeader>

      {error ? (
        <div className="mt-6">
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
        </div>
      ) : null}

      {isPending ? (
        <div className="mt-8">
          <SkeletonRows rows={5} label="Loading your projects" />
        </div>
      ) : !data ? null : data.length === 0 ? (
        <div className="max-w-md py-8">
          <h2 className="font-display text-lg font-semibold text-primary">
            {canWrite ? 'Start with one video' : 'No projects yet'}
          </h2>
          <p className="mb-4 mt-1.5 text-sm leading-6 text-secondary">
            A project keeps the idea, the hooks you tried, the one you picked
            and your notes in one place.
          </p>
          {newButton}
        </div>
      ) : (
        <>
          <div className="mt-6 grid gap-2 sm:grid-cols-[minmax(0,1fr)_11rem_11rem_auto]">
            <input
              type="search"
              aria-label="Search projects"
              placeholder="Search projects"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className={field}
            />
            <select
              aria-label="Filter by status"
              value={show}
              onChange={(event) => setShow(event.target.value as Show)}
              className={field}
            >
              <option value="">Any status</option>
              {projectStatuses.map((status) => (
                <option key={status} value={status}>
                  {statusLabels[status]}
                </option>
              ))}
              <option value="favorites">Favourites</option>
              <option value="archived">Archived ({archived})</option>
            </select>
            <select
              aria-label="Filter by platform"
              value={platform}
              onChange={(event) =>
                setPlatform(event.target.value as Platform | '')
              }
              className={field}
            >
              <option value="">All platforms</option>
              {platforms.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
            <div
              role="group"
              aria-label="View"
              className="flex justify-self-start rounded-md border border-white/15"
            >
              {(
                [
                  ['grid', 'Grid', LayoutGrid],
                  ['list', 'List', List],
                ] as const
              ).map(([value, label, Icon]) => (
                <button
                  key={value}
                  type="button"
                  aria-label={label}
                  title={label}
                  aria-pressed={view === value}
                  onClick={() => viewStore.set(value)}
                  className={`grid h-[42px] w-11 place-items-center rounded-md transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber ${
                    view === value
                      ? 'bg-white/10 text-primary'
                      : 'text-secondary hover:text-cyan'
                  }`}
                >
                  <Icon size={17} aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>
          <p role="status" className="mt-3 text-xs text-secondary">
            {visible.length} {visible.length === 1 ? 'project' : 'projects'},
            last updated first
          </p>
          {visible.length === 0 ? (
            isFiltered ? (
              <p className="py-10 text-sm text-secondary">
                {show === 'archived' && archived === 0
                  ? 'Nothing is archived. Archive a project to move it out of the way without deleting it.'
                  : 'No projects match. Try fewer words or another filter.'}
              </p>
            ) : (
              <EmptyState title="Everything is archived">
                Choose “Archived” in the status filter to see those projects, or
                start a new one.
              </EmptyState>
            )
          ) : (
            <ul
              className={
                view === 'grid'
                  ? 'mt-3 grid gap-4 grid-cols-[repeat(auto-fill,minmax(min(100%,18.5rem),1fr))]'
                  : 'mt-3 divide-y divide-white/10 border-y border-white/10'
              }
            >
              {visible.map((project) => (
                <ProjectItem
                  key={project.id}
                  project={project}
                  finalHook={finalHooks?.[project.id]}
                  view={view}
                />
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
