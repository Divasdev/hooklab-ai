import type { Json, Row } from '../types/database';
import type { Production, ProductionContent } from '../types/production';
import { NewerVersion, type Stored } from '../utils/documentSession';
import { newProduction, parsePlan, parseProgress } from '../utils/production';
import { askCloud, CloudError } from './cloud';
import { ownedBy, type Workspace } from './workspace';

/** Where filming notes are kept: the account, or a guest's own browser. */
export interface ProductionStorage {
  /** Revision 0 and an empty plan when the script has none yet. */
  load: (scriptId: string) => Promise<Stored<ProductionContent>>;
  save: (
    scriptId: string,
    revision: number,
    content: ProductionContent,
  ) => Promise<Stored<ProductionContent>>;
}

const toStored = (
  row: Pick<Row<'script_productions'>, 'plan' | 'progress' | 'revision'>,
): Stored<ProductionContent> => ({
  revision: row.revision,
  content: {
    plan: parsePlan(row.plan),
    progress: parseProgress(row.progress),
  },
});
const toColumns = ({ plan, progress }: ProductionContent) => ({
  plan: plan as unknown as Json,
  progress: progress as unknown as Json,
});

const openStorage = (team: Workspace): ProductionStorage => ({
  load: async (scriptId) => {
    const { data } = await askCloud((cloud) =>
      cloud.from('script_productions').select('*').eq('script_id', scriptId),
    );
    return data[0]
      ? toStored(data[0])
      : { revision: 0, content: newProduction() };
  },

  save: async (scriptId, revision, content) => {
    const { data } = await askCloud((cloud) =>
      revision === 0
        ? cloud
            .from('script_productions')
            .upsert(
              [
                {
                  ...ownedBy(team),
                  script_id: scriptId,
                  ...toColumns(content),
                },
              ],
              { onConflict: 'script_id', ignoreDuplicates: true },
            )
            .select()
        : cloud
            .from('script_productions')
            .update(toColumns(content))
            .eq('script_id', scriptId)
            .eq('revision', revision)
            .select(),
    );
    if (data[0]) return toStored(data[0]);
    const newest = await cloudProductions.load(scriptId);
    // Notes only disappear together with their script.
    if (newest.revision === 0) throw new CloudError('missing');
    if (newest.revision === revision) throw new CloudError('refused');
    throw new NewerVersion(newest);
  },
});

export const cloudProductions = openStorage(null);

/** Filming notes for the scripts of a team, or for one's own. */
export const productionsOf = (team: Workspace): ProductionStorage =>
  team ? openStorage(team) : cloudProductions;

/** For the export of an account, so only what is the person's own. */
export const listProductions = async (): Promise<Production[]> => {
  const { data } = await askCloud((cloud) =>
    cloud
      .from('script_productions')
      .select('*')
      .is('team_id', null)
      .limit(1000),
  );
  return data.map((row) => {
    const { revision, content } = toStored(row);
    return { scriptId: row.script_id, revision, ...content };
  });
};
