import { FileText } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import { scriptsPath } from '../../config/routes';
import { scriptStatusLabels } from '../../data/scripts';
import { useAccountId } from '../../hooks/useAccountData';
import { useProjects } from '../../hooks/useProjects';
import { useScripts } from '../../hooks/useScripts';
import { cloudMessage } from '../../services/cloud';
import type { Script } from '../../types/scripts';
import { describeTime } from '../../utils/projects';
import { countOpen, scriptTiming } from '../../utils/scripts';
import { Notice } from '../Notice';
import { field, quietButton } from '../styles';
import { SkeletonRows } from '../ui/Skeleton';

/** One script in a list, with what still has to happen to it. */
export function ScriptItem({
  script,
  projectTitle,
}: {
  script: Script;
  projectTitle?: string;
}) {
  const hasAccount = useAccountId() !== '';
  const { seconds } = scriptTiming(script.scenes, script.seconds);
  const open = countOpen(script.scenes);
  return (
    <li className="py-3.5">
      <Link
        to={scriptsPath(hasAccount, script.id)}
        className="group flex items-start gap-3 rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber"
      >
        <FileText
          size={18}
          aria-hidden="true"
          className="mt-1 shrink-0 text-secondary"
        />
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 break-words text-base font-medium leading-6 text-primary transition-colors group-hover:text-cyan">
            {script.title}
          </span>
          <span className="mt-0.5 flex flex-wrap gap-x-3 text-xs leading-5 text-secondary">
            {projectTitle ? <span>{projectTitle}</span> : null}
            <span>{script.platform}</span>
            <span className="tabular-nums">
              About {Math.round(seconds)} of {script.seconds} s
            </span>
            <span>{describeTime(script.updatedAt)}</span>
            {open > 0 ? (
              <span className="text-amber">
                {open} {open === 1 ? 'scene needs' : 'scenes need'} a detail
              </span>
            ) : null}
          </span>
        </span>
        <span
          className={`shrink-0 text-xs leading-6 ${script.status === 'approved' ? 'font-medium text-cyan' : 'text-secondary'}`}
        >
          {scriptStatusLabels[script.status]}
        </span>
      </Link>
    </li>
  );
}

export function ScriptList() {
  const { data, error, isPending, isFetching, refetch } = useScripts();
  const { data: projects } = useProjects();
  const [query, setQuery] = useState('');

  if (isPending) return <SkeletonRows label="Loading your scripts" />;
  if (!data) {
    return (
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
    );
  }

  const titles = new Map(projects?.map(({ id, title }) => [id, title]));
  const wanted = query.trim().toLocaleLowerCase();
  const visible = wanted
    ? data.filter((script) =>
        [
          script.title,
          script.brief.idea,
          titles.get(script.projectId ?? '') ?? '',
          ...script.scenes.map(({ spoken }) => spoken),
        ].some((text) => text.toLocaleLowerCase().includes(wanted)),
      )
    : data;

  return (
    <div>
      {data.length > 5 ? (
        <input
          type="search"
          aria-label="Search scripts"
          placeholder="Search titles and words"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className={`${field} mb-4 max-w-md`}
        />
      ) : null}
      {visible.length === 0 ? (
        <p className="py-4 text-sm text-secondary">
          {wanted ? 'No script has those words.' : 'No scripts yet.'}
        </p>
      ) : (
        <ul className="divide-y divide-white/10 border-y border-white/10">
          {visible.map((script) => (
            <ScriptItem
              key={script.id}
              script={script}
              projectTitle={titles.get(script.projectId ?? '')}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
