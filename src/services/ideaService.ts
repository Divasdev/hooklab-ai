import type { Insert, Row } from '../types/database';
import { parseIdea, type SavedIdea } from '../utils/workspace';
import { askCloud } from './cloud';
import {
  expectRemoved,
  inWorkspace,
  ownedBy,
  uniqueIn,
  type Workspace,
} from './workspace';

/** An account's saved ideas. The id the app uses is the row's client_id. */

export const cloudIdeaLimit = 1000;

const toIdea = (row: Row<'saved_ideas'>): SavedIdea[] => {
  const idea = parseIdea({ ...row, id: row.client_id });
  return idea
    ? [
        {
          ...idea,
          createdAt: Date.parse(row.created_at),
          projectId: row.project_id,
        },
      ]
    : [];
};

const toColumns = (idea: SavedIdea): Insert<'saved_ideas'> => ({
  client_id: idea.id,
  // Left out when it isn't known, so a change of words can't detach an idea.
  project_id: idea.projectId,
  title: idea.title.trim(),
  angle: idea.angle,
  hook: idea.hook,
  format: idea.format,
  effort: idea.effort,
  goal: idea.goal ?? null,
  shots: idea.shots,
  fill_in: idea.fill_in ?? '',
  check_numbers: idea.check_numbers ?? [],
  facts: idea.facts ?? '',
  series: idea.series ?? '',
  because: idea.because ?? '',
  platform: idea.platform ?? null,
  language: idea.language ?? null,
  created_at: new Date(idea.createdAt).toISOString(),
});

export const listIdeas = async (
  team: Workspace = null,
): Promise<SavedIdea[]> => {
  const { data } = await askCloud((cloud) =>
    inWorkspace(cloud.from('saved_ideas').select('*'), team)
      .order('created_at', { ascending: false })
      .limit(cloudIdeaLimit),
  );
  return data.flatMap(toIdea);
};

/** Returns how many were new; ones already saved are left as they are. */
export const addIdeas = async (
  ideas: SavedIdea[],
  team: Workspace = null,
): Promise<number> => {
  const { data } = await askCloud((cloud) =>
    cloud
      .from('saved_ideas')
      .upsert(
        ideas.map((idea) => ({ ...toColumns(idea), ...ownedBy(team) })),
        { onConflict: uniqueIn(team, 'client_id'), ignoreDuplicates: true },
      )
      .select('id'),
  );
  return data.length;
};

export const changeIdea = async (
  idea: SavedIdea,
  team: Workspace = null,
): Promise<void> => {
  await askCloud((cloud) =>
    inWorkspace(cloud.from('saved_ideas').update(toColumns(idea)), team)
      .eq('client_id', idea.id)
      .select('id')
      .single(),
  );
};

export const removeIdea = async (
  id: string,
  team: Workspace = null,
): Promise<void> => {
  const { data } = await askCloud((cloud) =>
    inWorkspace(cloud.from('saved_ideas').delete(), team)
      .eq('client_id', id)
      .select('id'),
  );
  expectRemoved(team, data);
};
