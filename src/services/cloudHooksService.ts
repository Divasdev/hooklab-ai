import type { Insert, Json, Row } from '../types/database';
import {
  modes,
  platforms,
  type CompareHooksResponse,
  type GenerateHooksRequest,
  type HistoryEntry,
  type HookResult,
  type RoastCritique,
} from '../types/hooks';
import type { SavedHook } from '../utils/savedHooks';
import { askCloud } from './cloud';

// --- Saved hooks ------------------------------------------------------------------

export const cloudHookLimit = 1000;

const toSavedHook = (row: Row<'saved_hooks'>): SavedHook => ({
  id: row.id,
  text: row.hook_text,
  framework: row.framework,
  platform:
    platforms.find((platform) => platform === row.platform) ??
    'Instagram Reels',
  labels: row.labels,
  createdAt: Date.parse(row.created_at),
});

export const listSavedHooks = async (): Promise<SavedHook[]> => {
  const { data } = await askCloud((cloud) =>
    cloud
      .from('saved_hooks')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(cloudHookLimit),
  );
  return data.map(toSavedHook);
};

type NewSavedHook = Pick<SavedHook, 'text' | 'framework' | 'platform'> &
  Partial<Pick<SavedHook, 'labels' | 'createdAt'>>;

const toSavedColumns = (hook: NewSavedHook): Insert<'saved_hooks'> => ({
  hook_text: hook.text,
  framework: hook.framework,
  platform: hook.platform,
  labels: hook.labels ?? '',
  created_at: new Date(hook.createdAt ?? Date.now()).toISOString(),
});

/** Returns how many were new; ones already saved are left as they are. */
export const addSavedHooks = async (hooks: NewSavedHook[]): Promise<number> => {
  const { data } = await askCloud((cloud) =>
    cloud
      .from('saved_hooks')
      .upsert(hooks.map(toSavedColumns), {
        onConflict: 'user_id,platform,text_hash',
        ignoreDuplicates: true,
      })
      .select('id'),
  );
  return data.length;
};

export const removeSavedHook = async (id: string): Promise<void> => {
  await askCloud((cloud) => cloud.from('saved_hooks').delete().eq('id', id));
};

export const labelSavedHook = async (
  id: string,
  labels: string,
): Promise<void> => {
  await askCloud((cloud) =>
    cloud.from('saved_hooks').update({ labels }).eq('id', id),
  );
};

// --- History ----------------------------------------------------------------------

export const historyPageSize = 30;

/** Everything about a run except its results, which are loaded when opened. */
export type HistoryItem = Omit<HistoryEntry, 'hooks' | 'roast' | 'compare'> & {
  projectId?: string | null;
};

type HistoryRow = Pick<
  Row<'generation_history'>,
  'id' | 'mode' | 'input_data' | 'created_at' | 'project_id'
>;

const toHistoryItem = (row: HistoryRow): HistoryItem => ({
  ...(row.input_data as unknown as GenerateHooksRequest),
  id: row.id,
  mode: modes.find((mode) => mode === row.mode) ?? 'generate',
  timestamp: Date.parse(row.created_at),
  projectId: row.project_id,
});

export const listHistory = async (offset: number): Promise<HistoryItem[]> => {
  const { data } = await askCloud((cloud) =>
    cloud
      .from('generation_history')
      .select('id, mode, input_data, created_at, project_id')
      .order('created_at', { ascending: false })
      .range(offset, offset + historyPageSize - 1),
  );
  return data.map(toHistoryItem);
};

export const countHistory = async (): Promise<number> => {
  const { count } = await askCloud((cloud) =>
    cloud.from('generation_history').select('id', { count: 'exact' }).limit(1),
  );
  return count;
};

export const loadHistoryEntry = async (
  id: string,
): Promise<HistoryEntry & Pick<HistoryItem, 'projectId'>> => {
  const { data } = await askCloud((cloud) =>
    cloud.from('generation_history').select('*').eq('id', id).single(),
  );
  const result = data.result_data as unknown as {
    hooks?: HookResult[];
    roast?: RoastCritique;
    compare?: CompareHooksResponse;
  };
  return {
    ...toHistoryItem(data),
    hooks: result.hooks,
    roast: result.roast,
    compare: result.compare,
  };
};

const toHistoryColumns = (
  entry: HistoryEntry,
  projectId: string | null,
): Insert<'generation_history'> => {
  const { id, timestamp, mode, hooks, roast, compare, ...input } = entry;
  // Who the creator is belongs to their profile, not to every old entry.
  delete input.creator;
  return {
    client_id: id,
    mode,
    project_id: projectId,
    input_data: input as unknown as Json,
    result_data: { hooks, roast, compare } as unknown as Json,
    created_at: new Date(timestamp).toISOString(),
  };
};

/** Returns how many were new. The same run is never stored twice. */
export const addHistory = async (
  entries: HistoryEntry[],
  projectId: string | null = null,
): Promise<number> => {
  const { data } = await askCloud((cloud) =>
    cloud
      .from('generation_history')
      .upsert(
        entries.map((entry) => toHistoryColumns(entry, projectId)),
        { onConflict: 'user_id,client_id', ignoreDuplicates: true },
      )
      .select('id'),
  );
  return data.length;
};

export const removeHistory = async (id: string): Promise<void> => {
  await askCloud((cloud) =>
    cloud.from('generation_history').delete().eq('id', id),
  );
};

export const clearHistory = async (userId: string): Promise<void> => {
  await askCloud((cloud) =>
    cloud.from('generation_history').delete().eq('user_id', userId),
  );
};
