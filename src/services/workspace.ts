import { mergeText } from '../utils/mergeChanges';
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

/**
 * Stores texts that several people may write in. `seen` is what they said when
 * this person began; what others wrote since then stays, too. A row carries the
 * moment of its last change, so nobody can slip in between looking and storing.
 */
export const storeTexts = async <Row extends { updated_at: string }>(
  mine: Record<string, string>,
  seen: Record<string, string>,
  read: () => Promise<Row>,
  /** Empty when the row changed after `at`, or may not be changed. */
  write: (texts: Record<string, string>, at: string) => Promise<Row[]>,
): Promise<Row> => {
  for (let tries = 0; tries < 5; tries += 1) {
    const found = await read();
    const theirs = found as unknown as Record<string, string>;
    const texts = Object.fromEntries(
      Object.entries(mine).map(([column, text]) => [
        column,
        mergeText(seen[column] ?? theirs[column], text, theirs[column]),
      ]),
    );
    const [saved] = await write(texts, found.updated_at);
    if (saved) return saved;
  }
  throw new CloudError('missing');
};
