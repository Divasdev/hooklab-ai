import { ChevronsUpDown, Plus, UserRound, Users } from 'lucide-react';

import { roleLabels } from '../../data/teams';
import { useProfile } from '../../hooks/useAccountData';
import { useOpenWorkspace, useTeam, useTeams } from '../../hooks/useTeams';
import { Avatar } from '../ui/Avatar';
import { Menu } from '../ui/Menu';

/**
 * Which workspace is open, and the way to another one. Someone without a team
 * has a single workspace, so there is nothing to show them.
 */
export function WorkspaceSwitch({
  narrow,
  onNavigate,
}: {
  narrow: boolean;
  onNavigate?: () => void;
}) {
  const { data: teams } = useTeams();
  const { data: profile } = useProfile();
  const team = useTeam();
  const open = useOpenWorkspace();
  if (!teams?.length) return null;

  const go = (next: string | null, to?: string): void => {
    onNavigate?.();
    open(next, to);
  };
  const name = team?.name ?? 'Your own workspace';
  const about = team
    ? `Team, ${roleLabels[team.role].toLowerCase()}`
    : 'Only you';
  return (
    <div className="mt-2">
      <Menu
        label={`Workspace: ${name} ${about}`}
        side="bottom"
        align="start"
        buttonClassName={`flex w-full items-center rounded-md border border-white/10 text-left transition-colors hover:border-cyan/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber ${
          narrow ? 'h-11 justify-center' : 'min-h-12 gap-2.5 px-2.5 py-1.5'
        }`}
        header={
          <>
            <p className="max-w-52 break-words text-sm font-medium text-primary">
              {name}
            </p>
            <p className="mt-0.5 max-w-52 text-xs leading-5 text-secondary">
              {team
                ? `You are ${team.role === 'owner' ? 'the owner' : roleLabels[team.role].toLowerCase()}. Everyone in the team sees what is here.`
                : 'Only you see what is here.'}
            </p>
          </>
        }
        items={[
          team && {
            label: 'Your own workspace',
            Icon: UserRound,
            onSelect: () => go(null),
          },
          ...teams
            .filter(({ id }) => id !== team?.id)
            .map((other) => ({
              label: other.name,
              Icon: Users,
              onSelect: () => go(other.id),
            })),
          {
            label: 'Start another team',
            Icon: Plus,
            onSelect: () => go(null, '/team'),
          },
        ]}
      >
        {team ? (
          <Avatar name={team.name} size={28} />
        ) : (
          <Avatar name={profile?.name || 'You'} size={28} />
        )}
        {narrow ? null : (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-primary">
                {name}
              </span>{' '}
              <span className="block truncate text-xs text-secondary">
                {about}
              </span>
            </span>
            <ChevronsUpDown
              size={16}
              aria-hidden="true"
              className="shrink-0 text-secondary"
            />
          </>
        )}
      </Menu>
    </div>
  );
}
