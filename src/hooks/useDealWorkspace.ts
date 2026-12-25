import { getWorkspaceId } from '../lib/accountScope';
import type { Workspace } from '../services/workspace';
import { useTeamCreator, useTeamId, useWorkspaceId } from './useAccountData';
import { useCan } from './useTeams';

/** Whose brand deals are open, and what may be done with them. */
export interface DealWorkspace {
  /** Names it in memory. "" for a guest, whose lists are never asked for. */
  id: string;
  team: Workspace;
  /** The creator a team is working for. Null in one's own workspace. */
  creatorId: string | null;
  /** Work on deals, deliverables, contacts and the media kit. */
  canEdit: boolean;
  /** Delete a whole deal, with its fee and payments. */
  canDelete: boolean;
  /** See and change the fee and the payments. */
  canSeeMoney: boolean;
}

/** The one place that knows about workspaces; everything else asks here. */
export const useDealWorkspace = (): DealWorkspace => {
  const can = useCan();
  return {
    id: useWorkspaceId(),
    team: useTeamId(),
    creatorId: useTeamCreator()?.id ?? null,
    canEdit: can('deal.write'),
    canDelete: can('deal.remove'),
    canSeeMoney: can('deal.money'),
  };
};

/** False once someone else is using the app, or another workspace is open. */
export const isOpenWorkspace = (id: string): boolean => getWorkspaceId() === id;
