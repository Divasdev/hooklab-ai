import type { Insert, Row, Update } from '../types/database';
import {
  hookWindows,
  languages,
  platforms,
  type HookScores,
} from '../types/hooks';
import {
  contentTypes,
  projectStatuses,
  type NewProjectHook,
  type Project,
  type ProjectChange,
  type ProjectTexts,
  type ProjectHook,
} from '../types/projects';
import { askCloud } from './cloud';
import {
  inWorkspace,
  ownedBy,
  storeTexts,
  uniqueIn,
  type Workspace,
} from './workspace';

const oneOf = <T>(allowed: readonly T[], value: unknown): T | undefined =>
  allowed.find((item) => item === value);

const toProject = (row: Row<'projects'>): Project => ({
  id: row.id,
  title: row.title,
  description: row.description,
  platform: oneOf(platforms, row.platform) ?? 'Instagram Reels',
  contentType: oneOf(contentTypes, row.content_type) ?? 'talking_head',
  status: oneOf(projectStatuses, row.status) ?? 'idea',
  originalIdea: row.original_idea,
  notes: row.notes,
  isFavorite: row.is_favorite,
  archivedAt: row.archived_at,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  teamId: row.team_id,
  creatorProfileId: row.creator_profile_id,
});

/**
 * Only what was given. An upsert names every key it finds as a column, and the
 * API would then write null over the default of the ones without a value.
 */
const given = <T extends object>(columns: T): T =>
  Object.fromEntries(
    Object.entries(columns).filter(([, value]) => value !== undefined),
  ) as T;

const toColumns = (change: ProjectChange): Update<'projects'> =>
  given({
    title: change.title?.trim(),
    description: change.description,
    platform: change.platform,
    content_type: change.contentType,
    status: change.status,
    original_idea: change.originalIdea,
    notes: change.notes,
    is_favorite: change.isFavorite,
    archived_at: change.archivedAt,
    creator_profile_id: change.creatorProfileId,
  });

/** Newest work first, of one workspace. */
export const listProjects = async (
  team: Workspace = null,
): Promise<Project[]> => {
  const { data } = await askCloud((cloud) =>
    inWorkspace(cloud.from('projects').select('*'), team)
      .order('updated_at', { ascending: false })
      .limit(1000),
  );
  return data.map(toProject);
};

export const loadProject = async (id: string): Promise<Project> => {
  const { data } = await askCloud((cloud) =>
    cloud.from('projects').select('*').eq('id', id).single(),
  );
  return toProject(data);
};

export const createProject = async (
  fields: ProjectChange,
  team: Workspace = null,
): Promise<Project> => {
  const { data } = await askCloud((cloud) =>
    cloud
      .from('projects')
      .insert({
        ...(toColumns(fields) as Insert<'projects'>),
        ...ownedBy(team),
      })
      .select()
      .single(),
  );
  return toProject(data);
};

/**
 * One idea starts one project, however often it is asked for: a second press,
 * a repeated request or another tab all get the first one.
 */
export const createProjectFrom = async (
  fields: ProjectChange,
  originId: string,
  team: Workspace = null,
): Promise<Project> => {
  await askCloud((cloud) =>
    cloud.from('projects').upsert(
      [
        {
          ...(toColumns(fields) as Insert<'projects'>),
          ...ownedBy(team),
          origin_id: originId,
        },
      ],
      { onConflict: uniqueIn(team, 'origin_id'), ignoreDuplicates: true },
    ),
  );
  const { data } = await askCloud((cloud) =>
    inWorkspace(cloud.from('projects').select('*'), team)
      .eq('origin_id', originId)
      .single(),
  );
  return toProject(data);
};

/**
 * Changes what is named. A text in `seen`, as it was when its writer began, is
 * put together with what others wrote in it meanwhile.
 */
export const updateProject = async (
  id: string,
  change: ProjectChange,
  seen: ProjectTexts = {},
): Promise<Project> => {
  const { original_idea, notes, ...rest } = toColumns(change);
  const texts = given({ original_idea, notes }) as Record<string, string>;
  if (Object.keys(texts).length > 0 && Object.keys(seen).length > 0) {
    const row = await storeTexts<Row<'projects'>>(
      texts,
      toColumns(seen) as Record<string, string>,
      async () =>
        (
          await askCloud((cloud) =>
            cloud.from('projects').select('*').eq('id', id).single(),
          )
        ).data,
      async (merged, at) =>
        (
          await askCloud((cloud) =>
            cloud
              .from('projects')
              .update({ ...rest, ...merged })
              .eq('id', id)
              .eq('updated_at', at)
              .select(),
          )
        ).data,
    );
    return toProject(row);
  }
  const { data } = await askCloud((cloud) =>
    cloud
      .from('projects')
      .update(toColumns(change))
      .eq('id', id)
      .select()
      .single(),
  );
  return toProject(data);
};

export const deleteProject = async (id: string): Promise<void> => {
  await askCloud((cloud) =>
    cloud.from('projects').delete().eq('id', id).select('id').single(),
  );
};

export const duplicateProject = async (id: string): Promise<string> => {
  const { data } = await askCloud((cloud) =>
    cloud.rpc('duplicate_project', { source_project: id }),
  );
  return data;
};

// --- Hooks in a project -----------------------------------------------------------

const toHook = (row: Row<'project_hooks'>): ProjectHook => ({
  id: row.id,
  text: row.hook_text,
  framework: row.framework,
  platform: oneOf(platforms, row.platform) ?? 'Instagram Reels',
  language: oneOf(languages, row.language) ?? null,
  scores: row.scores as unknown as HookScores | null,
  why: row.reasoning,
  onScreenText: row.on_screen_text,
  visual: row.visual_direction,
  hookWindow: oneOf(hookWindows, row.hook_window) ?? null,
  isSelected: row.is_selected,
  createdAt: row.created_at,
});

export const listProjectHooks = async (
  projectId: string,
): Promise<ProjectHook[]> => {
  const { data } = await askCloud((cloud) =>
    cloud
      .from('project_hooks')
      .select('*')
      .eq('project_id', projectId)
      .order('created_at', { ascending: false }),
  );
  return data.map(toHook);
};

/** The chosen line of every project that has one, by project id. */
export const listFinalHooks = async (
  team: Workspace = null,
): Promise<Record<string, string>> => {
  const { data } = await askCloud((cloud) =>
    inWorkspace(
      cloud.from('project_hooks').select('project_id, hook_text'),
      team,
    ).eq('is_selected', true),
  );
  return Object.fromEntries(data.map((row) => [row.project_id, row.hook_text]));
};

/**
 * Adding a line the project already has changes nothing. Returns the new hook's
 * id, or null when it was there before.
 */
export const addProjectHook = async (
  projectId: string,
  hook: NewProjectHook,
  team: Workspace = null,
): Promise<string | null> => {
  const { data } = await askCloud((cloud) =>
    cloud
      .from('project_hooks')
      .upsert(
        {
          ...ownedBy(team),
          project_id: projectId,
          hook_text: hook.text,
          framework: hook.framework.slice(0, 80),
          platform: hook.platform,
          language: hook.language ?? null,
          scores: hook.scores ? { ...hook.scores } : null,
          reasoning: (hook.why ?? '').slice(0, 1000),
          on_screen_text: (hook.onScreenText ?? '').slice(0, 300),
          visual_direction: (hook.visual ?? '').slice(0, 600),
          hook_window: hook.hookWindow ?? null,
        },
        { onConflict: 'project_id,text_hash', ignoreDuplicates: true },
      )
      .select('id'),
  );
  return data[0]?.id ?? null;
};

export const removeProjectHook = async (id: string): Promise<void> => {
  await askCloud((cloud) => cloud.from('project_hooks').delete().eq('id', id));
};

/** One final hook per project; null clears the choice. */
export const selectProjectHook = async (
  projectId: string,
  hookId: string | null,
): Promise<void> => {
  await askCloud((cloud) =>
    cloud.rpc('select_project_hook', {
      target_project: projectId,
      ...(hookId ? { target_hook: hookId } : {}),
    }),
  );
};
