import { useTeamWork } from '../../hooks/useTeamWork';
import { teamProblem } from '../../services/teamService';
import type { ReviewLink } from '../../types/teams';
import { describeDay, toDay } from '../../utils/dates';
import { describeTime } from '../../utils/projects';
import { showToast } from '../../utils/toast';
import { quietButton } from '../styles';

const rights = ({ canComment, canApprove }: ReviewLink): string =>
  canComment && canApprove
    ? 'Reads, comments, approves'
    : canApprove
      ? 'Reads and approves'
      : canComment
        ? 'Reads and comments'
        : 'Only reads';

/** Client links that work now, each with its off switch. */
export function LinkList({
  links,
  placeOf,
}: {
  links: ReviewLink[];
  /** The name of the project or script, where that isn't clear already. */
  placeOf?: (link: ReviewLink) => string;
}) {
  const { revokeLink } = useTeamWork();
  return (
    <ul className="divide-y divide-white/10 border-y border-white/10">
      {links.map((link) => (
        <li
          key={link.id}
          className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5"
        >
          <div className="min-w-0 flex-1 basis-44">
            <p className="break-words text-sm font-medium text-primary">
              {link.clientName}
              {placeOf ? (
                <span className="font-normal text-secondary">
                  {' '}
                  sees {placeOf(link)}
                </span>
              ) : null}
            </p>
            <p className="text-xs leading-5 text-secondary">
              {rights(link)}. Ends{' '}
              {describeDay(toDay(new Date(link.expiresAt)))}.{' '}
              {link.lastOpenedAt
                ? `Last opened ${describeTime(link.lastOpenedAt)}.`
                : 'Not opened yet.'}
            </p>
          </div>
          <button
            type="button"
            aria-label={`Turn off the link for ${link.clientName}`}
            disabled={revokeLink.isPending}
            onClick={() =>
              revokeLink.mutate(link.id, {
                onError: (error) =>
                  showToast(teamProblem(error), { tone: 'problem' }),
                onSuccess: () =>
                  showToast('The link is off. Nobody can open it any more.'),
              })
            }
            className={quietButton}
          >
            Turn off
          </button>
        </li>
      ))}
    </ul>
  );
}
