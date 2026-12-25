import { CloudError } from './cloud';

/**
 * Whose records a request is about: a team's, or the person's own (null). The
 * database decides what someone may see; this decides which of it they asked for,
 * so a team's work never turns up in someone's own lists, or the other way round.
 */
export type Workspace = string | null;

interface ByTeam<Q> {
  eq: (column: 'team_id', value: string) => Q;
  is: (column: 'team_id', value: null) => Q;
}

/** Only the rows of this workspace. */
export const inWorkspace = <Q>(query: Q, team: Workspace): Q => {
  const rows = query as unknown as ByTeam<Q>;
  return team ? rows.eq('team_id', team) : rows.is('team_id', null);
};

/** What a new row says about its owner. For a person the database fills it in. */
export const ownedBy = (team: Workspace): { team_id?: string } =>
  team ? { team_id: team } : {};

/** The id the browser gave a row is unique within its workspace. */
export const uniqueIn = (team: Workspace, column: string): string =>
  `${team ? 'team_id' : 'user_id'},${column}`;

/**
 * The database skips rows someone may not delete without saying so. In a team
 * that means a role that changed meanwhile, and nobody should think it worked.
 */
export const expectRemoved = (team: Workspace, rows: unknown[]): void => {
  if (team && rows.length === 0) throw new CloudError('missing');
};
