import { useQueryClient } from '@tanstack/react-query';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { flushSync } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';

import { PageFallback } from '../components/RouteHelpers';
import { useAccountId, useTeamId } from '../hooks/useAccountData';
import { useTeams, WorkspaceContext } from '../hooks/useTeams';
import { getTeamId, setTeamId } from '../lib/accountScope';
import { homePath } from '../utils/returnPath';
import { showToast } from '../utils/toast';

/**
 * Which workspace is open: the account's own, or a team's. A switch takes the
 * old pages off the screen first. A timer in them could still save a draft, and
 * it would land in the other workspace. The new pages wait for the new address:
 * the old one can name a project that would switch right back.
 */
export function WorkspaceProvider({
  children,
}: {
  /** Drawn anew for every workspace, so nothing on a page carries over. */
  children: (workspace: string) => ReactNode;
}) {
  const userId = useAccountId();
  const teamId = useTeamId();
  const client = useQueryClient();
  const navigate = useNavigate();
  const { data: teams, isPending } = useTeams();
  const { key: visit } = useLocation();
  const visitRef = useRef(visit);
  visitRef.current = visit;
  /** The visit to a page that ended with a switch. */
  const [left, setLeft] = useState<string | null>(null);
  const closed = left === visit;
  useEffect(() => {
    // Going back to it later is a new start.
    if (left !== null && left !== visit) setLeft(null);
  }, [left, visit]);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const open = useCallback(
    (next: string | null, to?: string): void => {
      if (next !== getTeamId()) {
        flushSync(() => setLeft(visitRef.current));
        setTeamId(next);
      }
      void navigate(to ?? homePath);
    },
    [navigate],
  );

  // Removed from the open team, or it was deleted: back to one's own work, and
  // nothing of the team stays in memory.
  const isGone = Boolean(
    teamId && teams && !teams.some(({ id }) => id === teamId),
  );
  useEffect(() => {
    if (!isGone || !teamId) return;
    // Not inside the effect: the pages have to be gone before the switch.
    const timer = window.setTimeout(() => {
      if (!alive.current || getTeamId() !== teamId) return;
      open(null);
      client.removeQueries({ queryKey: ['account', `${userId}/${teamId}`] });
      showToast(
        "You're no longer in that team, so this is your own workspace.",
      );
    });
    return () => window.clearTimeout(timer);
  }, [isGone, teamId, userId, client, open]);

  // The role decides what the pages offer, so a team's wait for it.
  const isWaiting = Boolean(teamId && isPending) || isGone;
  return (
    <WorkspaceContext.Provider value={open}>
      {closed || isWaiting ? <PageFallback /> : children(teamId ?? 'own')}
    </WorkspaceContext.Provider>
  );
}
