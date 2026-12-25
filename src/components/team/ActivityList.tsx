import { Link } from 'react-router-dom';

import { projectPath, scriptsPath } from '../../config/routes';
import { describeActivity } from '../../data/teams';
import { useProjects } from '../../hooks/useProjects';
import { useScripts } from '../../hooks/useScripts';
import { useActivity } from '../../hooks/useTeamWork';
import { useNames } from '../../hooks/useTeams';
import type { Activity } from '../../types/teams';
import { describeTime } from '../../utils/projects';
import { SkeletonRows } from '../ui/Skeleton';
import { LoadProblem } from './LoadProblem';

/** What happened, newest first, in one project or in the whole team. */
export function ActivityList({
  projectId,
  count = 8,
}: {
  projectId?: string;
  count?: number;
}) {
  const activity = useActivity(projectId);
  const who = useNames();
  const { data: projects } = useProjects();
  const { data: scripts } = useScripts();

  /** Where it happened, when that still exists and isn't this page. */
  const placeOf = (
    entry: Activity,
  ): { to: string; title: string } | undefined => {
    const script = scripts?.find(({ id }) => id === entry.scriptId);
    if (script) {
      return { to: scriptsPath(true, script.id), title: script.title };
    }
    const project = projectId
      ? undefined
      : projects?.find(({ id }) => id === entry.projectId);
    return project && { to: projectPath(project.id), title: project.title };
  };

  if (activity.isPending) return <SkeletonRows label="Loading the activity" />;
  if (!activity.data) return <LoadProblem query={activity} />;
  if (activity.data.length === 0) {
    return (
      <p className="text-sm leading-6 text-secondary">
        Nothing has happened yet.
      </p>
    );
  }
  return (
    <ul className="space-y-3">
      {activity.data.slice(0, count).map((entry) => {
        const place = placeOf(entry);
        const line = describeActivity(entry, who);
        return (
          <li key={entry.id} className="text-sm leading-6">
            <p className="break-words text-primary">{line}</p>
            <p className="break-words text-xs leading-5 text-secondary">
              {place && !line.includes(`“${place.title}”`) ? (
                <>
                  <Link
                    to={place.to}
                    className="underline underline-offset-4 transition-colors hover:text-cyan"
                  >
                    {place.title}
                  </Link>
                  {', '}
                </>
              ) : null}
              <time dateTime={entry.createdAt}>
                {describeTime(entry.createdAt)}
              </time>
            </p>
          </li>
        );
      })}
    </ul>
  );
}
