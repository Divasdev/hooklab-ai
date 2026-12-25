import type { Insert, Json, Row } from '../types/database';
import type { ProductionContent } from '../types/production';
import type {
  NewScript,
  Script,
  ScriptContent,
  ScriptVersion,
  VersionReason,
} from '../types/scripts';
import { contentOf, parseScript, parseVersion } from '../utils/scripts';
import { askCloud, CloudError } from './cloud';
import {
  expectRemoved,
  inWorkspace,
  ownedBy,
  uniqueIn,
  type Workspace,
} from './workspace';

/**
 * Where scripts are kept. An account's are in the database, a guest's in this
 * browser (utils/guestScripts); the editor doesn't know which it is using.
 */
export interface ScriptStorage {
  list: () => Promise<Script[]>;
  load: (id: string) => Promise<Script>;
  /** Asking again with the same clientId returns the first script. */
  create: (script: NewScript) => Promise<Script>;
  /** Fails with ScriptConflict when `revision` is no longer the newest. */
  save: (
    id: string,
    revision: number,
    content: ScriptContent,
  ) => Promise<Script>;
  setProject: (id: string, projectId: string | null) => Promise<Script>;
  remove: (id: string) => Promise<void>;
  listVersions: (id: string) => Promise<ScriptVersion[]>;
  addVersion: (
    id: string,
    reason: VersionReason,
    content: ScriptContent,
  ) => Promise<void>;
}

/** Someone, perhaps this person in another tab, saved a newer text. */
export class ScriptConflict extends Error {
  constructor(readonly newest: Script) {
    super('This script was changed somewhere else.');
    this.name = 'ScriptConflict';
  }
}

const toScript = (row: Row<'scripts'>): Script => {
  const script = parseScript({
    id: row.id,
    clientId: row.client_id,
    projectId: row.project_id,
    title: row.title,
    platform: row.platform,
    language: row.language,
    seconds: row.target_seconds,
    status: row.status,
    brief: row.brief,
    scenes: row.scenes,
    revision: row.revision,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  });
  if (!script) throw new CloudError('other');
  // Only a team's script says so. Nothing written to storage repeats this.
  return row.team_id
    ? { ...script, teamId: row.team_id, textHash: row.text_hash ?? '' }
    : script;
};

const toColumns = (content: ScriptContent) => ({
  title: content.title.trim() || 'Untitled script',
  platform: content.platform,
  language: content.language,
  target_seconds: content.seconds,
  status: content.status,
  brief: content.brief as unknown as Json,
  scenes: content.scenes as unknown as Json,
});

const openStorage = (team: Workspace): ScriptStorage => ({
  list: async () => {
    const { data } = await askCloud((cloud) =>
      inWorkspace(cloud.from('scripts').select('*'), team)
        .order('updated_at', { ascending: false })
        .limit(1000),
    );
    return data.map(toScript);
  },

  load: async (id) => {
    const { data } = await askCloud((cloud) =>
      cloud.from('scripts').select('*').eq('id', id).single(),
    );
    return toScript(data);
  },

  create: async (script) => {
    const row: Insert<'scripts'> = {
      ...toColumns(script),
      ...ownedBy(team),
      client_id: script.clientId,
      project_id: script.projectId,
    };
    await askCloud((cloud) =>
      cloud.from('scripts').upsert([row], {
        onConflict: uniqueIn(team, 'client_id'),
        ignoreDuplicates: true,
      }),
    );
    const { data } = await askCloud((cloud) =>
      inWorkspace(cloud.from('scripts').select('*'), team)
        .eq('client_id', script.clientId)
        .single(),
    );
    return toScript(data);
  },

  save: async (id, revision, content) => {
    const { data } = await askCloud((cloud) =>
      cloud
        .from('scripts')
        .update(toColumns(content))
        .eq('id', id)
        .eq('revision', revision)
        .select(),
    );
    if (data[0]) return toScript(data[0]);
    // Nothing matched: it was deleted (load fails), saved somewhere else, or
    // this person may only read it now.
    const newest = await cloudScripts.load(id);
    if (newest.revision === revision) throw new CloudError('refused');
    throw new ScriptConflict(newest);
  },

  setProject: async (id, projectId) => {
    const { data } = await askCloud((cloud) =>
      cloud
        .from('scripts')
        .update({ project_id: projectId })
        .eq('id', id)
        .select()
        .single(),
    );
    return toScript(data);
  },

  remove: async (id) => {
    const { data } = await askCloud((cloud) =>
      cloud.from('scripts').delete().eq('id', id).select('id'),
    );
    expectRemoved(team, data);
  },

  listVersions: async (id) => {
    const { data } = await askCloud((cloud) =>
      cloud
        .from('script_versions')
        .select('*')
        .eq('script_id', id)
        .order('created_at', { ascending: false })
        .limit(50),
    );
    return data.flatMap(
      (row) =>
        parseVersion({
          id: row.id,
          reason: row.reason,
          content: row.content,
          createdAt: row.created_at,
        }) ?? [],
    );
  },

  addVersion: async (id, reason, content) => {
    await askCloud((cloud) =>
      cloud.from('script_versions').insert({
        ...ownedBy(team),
        script_id: id,
        reason,
        content: contentOf(content) as unknown as Json,
      }),
    );
  },
});

/** The account's own scripts. */
export const cloudScripts = openStorage(null);

const teamStorages = new Map<string, ScriptStorage>();
/** The scripts of a team, or one's own without one. Always the same object. */
export const scriptsOf = (team: Workspace): ScriptStorage => {
  if (!team) return cloudScripts;
  const storage = teamStorages.get(team) ?? openStorage(team);
  teamStorages.set(team, storage);
  return storage;
};

/** A script from somewhere else, with the earlier texts that belong to it. */
export interface ScriptCopy {
  script: Script;
  versions: ScriptVersion[];
  /** How it is filmed, when that was planned. */
  production: ProductionContent | null;
}

/** The account's ids of scripts that were copied by their clientId. */
const idsOf = async (copies: ScriptCopy[]): Promise<Map<string, string>> => {
  const { data } = await askCloud((cloud) =>
    cloud
      .from('scripts')
      .select('id, client_id')
      // Only their own: that is where a guest's scripts were copied to.
      .is('team_id', null)
      .in(
        'client_id',
        copies.map(({ script }) => script.clientId),
      ),
  );
  return new Map(data.map((row) => [row.client_id, row.id]));
};

/** Adds the earlier versions that aren't there yet, told apart by their time. */
const addVersions = async (
  copies: ScriptCopy[],
  ids: Map<string, string>,
): Promise<void> => {
  const { data: stored } = await askCloud((cloud) =>
    cloud
      .from('script_versions')
      .select('script_id, created_at')
      .in('script_id', [...ids.values()]),
  );
  const stamp = (id: string, time: string): string =>
    `${id} ${Date.parse(time)}`;
  const known = new Set(
    stored.map((row) => stamp(row.script_id, row.created_at)),
  );
  const missing = copies.flatMap(({ script, versions }) => {
    const id = ids.get(script.clientId);
    return id
      ? versions
          .filter(({ createdAt }) => !known.has(stamp(id, createdAt)))
          .map((version) => ({
            script_id: id,
            reason: version.reason,
            content: version.content as unknown as Json,
            created_at: version.createdAt,
          }))
      : [];
  });
  if (missing.length === 0) return;
  await askCloud((cloud) => cloud.from('script_versions').insert(missing));
};

/** Notes that are in the account already may be newer, so they stay. */
const addProductions = async (
  copies: ScriptCopy[],
  ids: Map<string, string>,
): Promise<void> => {
  await askCloud((cloud) =>
    cloud.from('script_productions').upsert(
      copies.flatMap(({ script, production }) => {
        const id = ids.get(script.clientId);
        return id && production
          ? [
              {
                script_id: id,
                plan: production.plan as unknown as Json,
                progress: production.progress as unknown as Json,
              },
            ]
          : [];
      }),
      { onConflict: 'script_id', ignoreDuplicates: true },
    ),
  );
};

/**
 * For copying a guest's scripts: how many were not in the account yet. A script
 * that is there keeps its text. Asking again finishes a copy that broke off.
 */
export const addScripts = async (copies: ScriptCopy[]): Promise<number> => {
  const { data: added } = await askCloud((cloud) =>
    cloud
      .from('scripts')
      .upsert(
        copies.map(({ script }) => ({
          ...toColumns(script),
          client_id: script.clientId,
          created_at: script.createdAt,
        })),
        { onConflict: 'user_id,client_id', ignoreDuplicates: true },
      )
      .select('id'),
  );
  const withVersions = copies.filter(({ versions }) => versions.length > 0);
  const filmed = copies.filter(({ production }) => production !== null);
  if (withVersions.length + filmed.length > 0) {
    const ids = await idsOf(copies);
    if (withVersions.length > 0) await addVersions(withVersions, ids);
    if (filmed.length > 0) await addProductions(filmed, ids);
  }
  return added.length;
};
