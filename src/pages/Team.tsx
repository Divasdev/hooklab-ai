import { useId, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { PageHeader } from '../components/PageHeader';
import { EditableTitle } from '../components/projects/EditableTitle';
import { secondaryButton, sectionTitle, textLink } from '../components/styles';
import { ActivityList } from '../components/team/ActivityList';
import { LinkList } from '../components/team/LinkList';
import { LoadProblem } from '../components/team/LoadProblem';
import { RoleTable } from '../components/team/RoleTable';
import { StartTeam } from '../components/team/StartTeam';
import { TeamEnding } from '../components/team/TeamEnding';
import { TeamInvitations } from '../components/team/TeamInvitations';
import { TeamPeople } from '../components/team/TeamPeople';
import { SkeletonRows } from '../components/ui/Skeleton';
import { can } from '../config/teamPermissions';
import { aRole, roleHints, roleLabels } from '../data/teams';
import { usePageMeta } from '../hooks/usePageMeta';
import { useProjects } from '../hooks/useProjects';
import { useScripts } from '../hooks/useScripts';
import { useLinks } from '../hooks/useTeamWork';
import {
  useOpenWorkspace,
  useTeam,
  useTeamActions,
  useTeams,
} from '../hooks/useTeams';
import { teamProblem } from '../services/teamService';
import { teamLimits, type Team as TeamInfo } from '../types/teams';
import { showToast } from '../utils/toast';

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className="min-w-0 border-t border-white/10 pt-7"
    >
      <h2 id={id} className={`${sectionTitle} mb-4`}>
        {title}
      </h2>
      {children}
    </section>
  );
}

/** Every link a client can open now, across the whole team. */
function ActiveLinks() {
  const links = useLinks(true);
  const { data: projects } = useProjects();
  const { data: scripts } = useScripts();
  if (links.isPending) return <SkeletonRows label="Loading the links" />;
  if (!links.data) return <LoadProblem query={links} />;
  if (links.data.length === 0) {
    return (
      <p className="max-w-[65ch] text-sm leading-6 text-secondary">
        No client can see anything now. Links are made on the page of a project
        or a script.
      </p>
    );
  }
  return (
    <LinkList
      links={links.data}
      placeOf={({ projectId, scriptId }) =>
        projectId
          ? `the project “${projects?.find(({ id }) => id === projectId)?.title ?? '…'}”`
          : `the script “${scripts?.find(({ id }) => id === scriptId)?.title ?? '…'}”`
      }
    />
  );
}

function OpenTeam({ team }: { team: TeamInfo }) {
  const { rename } = useTeamActions();
  usePageMeta(`${team.name} – HookLab.AI`, '/app');
  return (
    <div>
      <header>
        {can(team.role, 'team.rename') ? (
          <EditableTitle
            title={team.name}
            what="team"
            max={teamLimits.name}
            onSave={(name) =>
              rename.mutate(name, {
                onError: (error) =>
                  showToast(teamProblem(error), { tone: 'problem' }),
              })
            }
          />
        ) : (
          <h1 className="break-words font-display text-[1.75rem] font-semibold leading-tight tracking-[-0.01em] text-primary">
            {team.name}
          </h1>
        )}
        <p className="mt-1.5 max-w-[65ch] text-sm leading-6 text-secondary">
          You are {aRole(team.role)} here. While this workspace is open, what
          you make belongs to the team and everyone in it can see it. Your own
          workspace stays private.
        </p>
      </header>

      <div className="mt-8 grid gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="min-w-0 space-y-10">
          <Section title="People">
            <TeamPeople team={team} />
            {can(team.role, 'member.manage') ? (
              <div className="mt-8">
                <h3 className="mb-3 text-base font-semibold text-primary">
                  Invite someone
                </h3>
                <TeamInvitations team={team} />
              </div>
            ) : null}
          </Section>
          {can(team.role, 'link.manage') ? (
            <Section title="Client links">
              <ActiveLinks />
            </Section>
          ) : null}
          <Section title="Who may do what">
            <p className="mb-3 max-w-[65ch] text-sm leading-6 text-secondary">
              {roleLabels[team.role]}: {roleHints[team.role]}
            </p>
            <RoleTable />
            <p className="mt-4 max-w-[65ch] text-sm leading-6 text-secondary">
              A few things stay with each person, in a team too: results of
              posted videos, My Voice, saved hooks, history and Pro. What you
              ask the AI here counts on your own daily limits.
            </p>
          </Section>
          <Section
            title={
              can(team.role, 'team.transfer') ? 'Hand over or delete' : 'Leave'
            }
          >
            <TeamEnding team={team} />
          </Section>
        </div>
        <aside className="min-w-0">
          <Section title="Activity">
            <ActivityList count={12} />
          </Section>
        </aside>
      </div>
    </div>
  );
}

/** In one's own workspace: the teams there are, and a way to start one. */
function OwnTeams() {
  const teams = useTeams();
  const open = useOpenWorkspace();
  return (
    <div>
      <PageHeader title="Teams">
        Work on projects together, with roles, comments and approvals. Your own
        projects stay private: nothing is shared until you copy or move it into
        a team yourself.
      </PageHeader>
      {teams.isPending ? (
        <div className="mt-8">
          <SkeletonRows label="Loading your teams" />
        </div>
      ) : !teams.data ? (
        <div className="mt-6">
          <LoadProblem query={teams} />
        </div>
      ) : (
        <>
          {teams.data.length > 0 ? (
            <ul className="mt-6 max-w-2xl divide-y divide-white/10 border-y border-white/10">
              {teams.data.map((team) => (
                <li key={team.id} className="flex items-center gap-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-base font-medium text-primary">
                      {team.name}
                    </p>
                    <p className="text-xs leading-5 text-secondary">
                      {roleLabels[team.role]}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={`Open ${team.name}`}
                    onClick={() => open(team.id)}
                    className={secondaryButton}
                  >
                    Open
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          <section aria-labelledby="start-team" className="mt-10">
            <h2 id="start-team" className={`${sectionTitle} mb-3`}>
              {teams.data.length > 0 ? 'Start another team' : 'Start a team'}
            </h2>
            <StartTeam />
            <p className="mt-6 max-w-[65ch] text-sm leading-6 text-secondary">
              Joining someone else's team works with the link they send you. The
              name others see is the display name in{' '}
              <Link to="/settings#account" className={textLink}>
                Settings
              </Link>
              .
            </p>
          </section>
        </>
      )}
    </div>
  );
}

export default function Team() {
  const team = useTeam();
  return team ? <OpenTeam key={team.id} team={team} /> : <OwnTeams />;
}
