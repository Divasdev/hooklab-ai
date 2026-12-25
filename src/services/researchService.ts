import type { Insert, Row } from '../types/database';
import type {
  ReadPage,
  ResearchPlace,
  ResearchSource,
} from '../types/research';
import { researchLimits } from '../types/research';
import { getWorkspaceId } from '../lib/accountScope';
import { applyUsage } from '../utils/account';
import { mergeSource, parseSource } from '../utils/research';
import {
  HookLabApiError,
  isRecord,
  postJson,
  readJson,
  readUsageHeader,
  throwApiError,
} from './api';
import { askCloud, CloudError } from './cloud';
import {
  expectRemoved,
  inWorkspace,
  ownedBy,
  uniqueIn,
  type Workspace,
} from './workspace';

/**
 * Where research is kept: an account's in the database, a guest's in this
 * browser (utils/guestResearch). The id the app uses is the row's client_id.
 */
export interface ResearchStorage {
  list: (place: ResearchPlace) => Promise<ResearchSource[]>;
  /** Subjects by name that have notes, for work without a project or script. */
  topics: () => Promise<string[]>;
  /** How many were new. One that is there already stays as it is. */
  add: (sources: ResearchSource[]) => Promise<number>;
  /**
   * `seen` is the source as it was when its writer began: what others changed
   * since then stays. Gives back what is stored now.
   */
  change: (
    source: ResearchSource,
    seen: ResearchSource,
  ) => Promise<ResearchSource>;
  remove: (id: string) => Promise<void>;
}

const placeOf = (row: Row<'research_sources'>): ResearchPlace =>
  row.project_id
    ? { type: 'project', id: row.project_id }
    : row.script_id
      ? { type: 'script', id: row.script_id }
      : { type: 'topic', id: row.topic ?? '' };

const toSource = (row: Row<'research_sources'>): ResearchSource[] => {
  const source = parseSource({
    id: row.client_id,
    place: placeOf(row),
    kind: row.kind,
    title: row.title,
    url: row.url,
    text: row.body,
    sourceDay: row.source_day,
    readDay: row.read_day,
    read:
      row.origin === 'retrieved'
        ? { readAt: row.read_at, proof: row.read_proof }
        : null,
    createdAt: Date.parse(row.created_at),
  });
  return source ? [source] : [];
};

const toColumns = (source: ResearchSource) => ({
  kind: source.kind,
  title: source.title,
  url: source.url || null,
  body: source.text,
  source_day: source.sourceDay,
  read_day: source.readDay,
  origin: source.read ? 'retrieved' : 'pasted',
  read_at: source.read?.readAt ?? null,
  read_proof: source.read?.proof ?? null,
});

const toRow = (source: ResearchSource): Insert<'research_sources'> => ({
  ...toColumns(source),
  client_id: source.id,
  project_id: source.place.type === 'project' ? source.place.id : null,
  script_id: source.place.type === 'script' ? source.place.id : null,
  topic: source.place.type === 'topic' ? source.place.id.trim() : null,
  created_at: new Date(source.createdAt || Date.now()).toISOString(),
});

const placeColumn = {
  project: 'project_id',
  script: 'script_id',
  topic: 'topic',
} as const;

const openStorage = (team: Workspace): ResearchStorage => ({
  list: async (place) => {
    const { data } = await askCloud((cloud) =>
      inWorkspace(cloud.from('research_sources').select('*'), team)
        .eq(placeColumn[place.type], place.id)
        .order('created_at', { ascending: false })
        .limit(researchLimits.account),
    );
    return data.flatMap(toSource);
  },

  topics: async () => {
    const { data } = await askCloud((cloud) =>
      inWorkspace(cloud.from('research_sources').select('topic'), team)
        .not('topic', 'is', null)
        .order('created_at', { ascending: false }),
    );
    return [...new Set(data.flatMap(({ topic }) => topic ?? []))];
  },

  add: async (sources) => {
    if (sources.length === 0) return 0;
    const { data } = await askCloud((cloud) =>
      cloud
        .from('research_sources')
        .upsert(
          sources.map((source) => ({ ...toRow(source), ...ownedBy(team) })),
          { onConflict: uniqueIn(team, 'client_id'), ignoreDuplicates: true },
        )
        .select('id'),
    );
    return data.length;
  },

  change: async (source, seen) => {
    for (let tries = 0; tries < 5; tries += 1) {
      const { data: row } = await askCloud((cloud) =>
        inWorkspace(cloud.from('research_sources').select('*'), team)
          .eq('client_id', source.id)
          .single(),
      );
      const [found = seen] = toSource(row);
      const merged = mergeSource(seen, source, found);
      const { data } = await askCloud((cloud) =>
        inWorkspace(
          cloud.from('research_sources').update(toColumns(merged)),
          team,
        )
          .eq('client_id', source.id)
          // Nobody can slip in between looking and storing.
          .eq('updated_at', row.updated_at)
          .select('id'),
      );
      if (data.length > 0) return merged;
    }
    throw new CloudError('missing');
  },

  remove: async (id) => {
    const { data } = await askCloud((cloud) =>
      inWorkspace(cloud.from('research_sources').delete(), team)
        .eq('client_id', id)
        .select('id'),
    );
    expectRemoved(team, data);
  },
});

const opened = new Map<Workspace, ResearchStorage>();
/** The research of one workspace. The same object each time, for React. */
export const researchOf = (team: Workspace): ResearchStorage => {
  const storage = opened.get(team) ?? openStorage(team);
  opened.set(team, storage);
  return storage;
};

/** A person's own. */
export const cloudResearch: ResearchStorage & {
  /** Everything, for the download of the whole account. */
  listAll: () => Promise<ResearchSource[]>;
} = {
  ...researchOf(null),
  listAll: async () => {
    const { data } = await askCloud((cloud) =>
      inWorkspace(cloud.from('research_sources').select('*'), null)
        .order('created_at', { ascending: false })
        .limit(researchLimits.account),
    );
    return data.flatMap(toSource);
  },
};

/** A guest's source, with the name its script has in both places. */
export interface SourceCopy {
  source: ResearchSource;
  scriptClientId: string | null;
}

/**
 * For copying a guest's research. Its scripts have other ids in the account. One
 * whose script isn't there keeps its notes, under the script's name.
 */
export const addSourceCopies = async (
  copies: Array<SourceCopy & { scriptTitle: string }>,
): Promise<number> => {
  const names = copies.flatMap(({ scriptClientId }) => scriptClientId ?? []);
  const { data } =
    names.length > 0
      ? await askCloud((cloud) =>
          inWorkspace(cloud.from('scripts').select('id, client_id'), null).in(
            'client_id',
            names,
          ),
        )
      : { data: [] };
  const ids = new Map(data.map((row) => [row.client_id, row.id]));
  return cloudResearch.add(
    copies.map(({ source, scriptClientId, scriptTitle }) => {
      if (source.place.type !== 'script') return source;
      const id = ids.get(scriptClientId ?? '');
      return {
        ...source,
        place: id
          ? { type: 'script', id }
          : { type: 'topic', id: scriptTitle || 'Notes from before' },
      };
    }),
  );
};

// --- Reading pages ---------------------------------------------------------------

const path = '/api/research';

/** Whether this site can open pages itself. When in doubt it says no. */
export const loadReader = async (): Promise<{ canRead: boolean }> => {
  let response: Response;
  try {
    response = await fetch(path);
  } catch {
    throw new CloudError('offline', "Couldn't reach HookLab.");
  }
  const value = await readJson(response);
  return { canRead: response.ok && isRecord(value) && value.canRead === true };
};

const isPage = (value: unknown): value is ReadPage =>
  isRecord(value) &&
  typeof value.url === 'string' &&
  typeof value.title === 'string' &&
  typeof value.text === 'string' &&
  typeof value.readAt === 'string' &&
  typeof value.proof === 'string';

/** The text of one public page. Throws with words for the creator. */
export const readPage = async (url: string): Promise<ReadPage> => {
  const owner = getWorkspaceId();
  const response = await postJson(path, { action: 'read', url });
  const value = await readJson(response);
  if (!response.ok) throwApiError(response.status, value);
  const usage = readUsageHeader(response);
  if (usage) applyUsage(usage);
  if (getWorkspaceId() !== owner) {
    throw new HookLabApiError('This was for another workspace.', 409);
  }
  if (isRecord(value) && isPage(value.page)) return value.page;
  throw new HookLabApiError(
    isRecord(value) && typeof value.problem === 'string'
      ? value.problem
      : "That page couldn't be read. Open it yourself and paste the part you need.",
    422,
  );
};

/** The ids of the sources the server really read. The browser can't tell. */
export const confirmReads = async (
  sources: ResearchSource[],
): Promise<string[]> => {
  const claimed = sources.filter(({ read }) => read !== null);
  const confirmed: string[] = [];
  for (let at = 0; at < claimed.length; at += researchLimits.confirm) {
    const group = claimed.slice(at, at + researchLimits.confirm);
    const response = await postJson(path, {
      action: 'confirm',
      sources: group.map(({ url, text, read }) => ({ url, text, ...read })),
    });
    const value = await readJson(response);
    if (!response.ok) throwApiError(response.status, value);
    const answers =
      isRecord(value) && Array.isArray(value.read) ? value.read : [];
    confirmed.push(
      ...group
        .filter((_, index) => answers[index] === true)
        .map(({ id }) => id),
    );
  }
  return confirmed;
};
