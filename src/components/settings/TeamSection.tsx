import { Link } from 'react-router-dom';

import { roleLabels } from '../../data/teams';
import { useOpenWorkspace, useTeam, useTeams } from '../../hooks/useTeams';
import { secondaryButton } from '../styles';
import { LoadProblem } from '../team/LoadProblem';
import { SkeletonRows } from '../ui/Skeleton';

/** The one place that mentions teams to someone who isn't in one. */
export function TeamSection() {
  const teams = useTeams();
  const team = useTeam();
  const open = useOpenWorkspace();

  if (teams.isPending) return <SkeletonRows label="Loading your teams" />;
  if (!teams.data) return <LoadProblem query={teams} />;
  if (teams.data.length === 0) {
    return (
      <>
        <p className="mb-4 max-w-[65ch] text-sm leading-6 text-secondary">
          Working with an editor, a manager or a client? A team has its own
          projects, with roles, comments and approvals. What you have now stays
          yours and private.
        </p>
        <Link to="/team" className={secondaryButton}>
          Start a team
        </Link>
      </>
    );
  }
  return (
    <>
      <p className="max-w-[65ch] text-sm leading-6 text-secondary">
        People in your teams see your display name. A team's admins also see
        your email address.
      </p>
      <ul className="mb-4 mt-3 max-w-2xl divide-y divide-white/10 border-y border-white/10">
        {teams.data.map((item) => (
          <li key={item.id} className="flex items-center gap-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="break-words text-sm font-medium text-primary">
                {item.name}
              </p>
              <p className="text-xs leading-5 text-secondary">
                {roleLabels[item.role]}
                {item.id === team?.id ? ', open now' : ''}
              </p>
            </div>
            <button
              type="button"
              aria-label={`Manage ${item.name}`}
              onClick={() => open(item.id, '/team')}
              className={secondaryButton}
            >
              Manage
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={() => open(null, '/team')}
        className={secondaryButton}
      >
        Start another team
      </button>
    </>
  );
}
