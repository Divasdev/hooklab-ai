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
  type ProjectFields,
  type ProjectHook,
} from '../types/projects';
import { askCloud } from './cloud';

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
});

const toColumns = (change: ProjectChange): Update<'projects'> => ({
  title: change.title?.trim(),
  description: change.description,
  platform: change.platform,
  content_type: change.contentType,
  status: change.status,
  original_idea: change.originalIdea,
  notes: change.notes,
  is_favorite: change.isFavorite,
  archived_at: change.archivedAt,
});

/** Newest work first. The access rules limit it to the signed-in account. */
export const listProjects = async (): Promise<Project[]> => {
  const { data } = await askCloud((cloud) =>
    cloud
      .from('projects')
      .select('*')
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
  fields: ProjectFields,
): Promise<Project> => {
  const { data } = await askCloud((cloud) =>
    cloud
      .from('projects')
      .insert(toColumns(fields) as Insert<'projects'>)
      .select()
      .single(),
  );
  return toProject(data);
};

export const updateProject = async (
  id: string,
  change: ProjectChange,
): Promise<Project> => {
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
export const listFinalHooks = async (): Promise<Record<string, string>> => {
  const { data } = await askCloud((cloud) =>
    cloud
      .from('project_hooks')
      .select('project_id, hook_text')
      .eq('is_selected', true),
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
): Promise<string | null> => {
  const { data } = await askCloud((cloud) =>
    cloud
      .from('project_hooks')
      .upsert(
        {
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
