import type { Json, Row } from '../types/database';
import type { HookLanguage } from '../types/hooks';
import type {
  PostSource,
  PublishContent,
  PublishSet,
  TranscriptItem,
} from '../types/publishing';
import { NewerVersion, type Stored } from '../utils/documentSession';
import { parsePublishSet, publishContentOf } from '../utils/publishing';
import { askCloud, CloudError } from './cloud';
import {
  expectRemoved,
  inWorkspace,
  ownedBy,
  uniqueIn,
  type Workspace,
} from './workspace';

/**
 * Where post texts are kept: the account, or a guest's own browser
 * (utils/guestPosts). The id the app uses is the row's client_id.
 */
export interface PostStorage {
  /** The pasted transcripts, without their texts. */
  listTranscripts: () => Promise<TranscriptItem[]>;
  /** Null when a script has none yet. A transcript has to be there. */
  load: (source: PostSource) => Promise<PublishSet | null>;
  /** Fails with NewerVersion when `revision` is no longer the newest. */
  save: (
    source: PostSource,
    revision: number,
    content: PublishContent,
  ) => Promise<PublishSet>;
  /** Asking again with the same id returns the first one. */
  start: (id: string, content: PublishContent) => Promise<PublishSet>;
  remove: (id: string) => Promise<void>;
}

const toSet = (row: Row<'publish_sets'>): PublishSet => {
  const set = parsePublishSet({
    id: row.client_id,
    scriptId: row.script_id,
    title: row.title,
    language: row.language,
    transcript: row.transcript,
    versions: row.versions,
    revision: row.revision,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  });
  if (!set) throw new CloudError('other');
  return set;
};

const toColumns = ({
  title,
  language,
  transcript,
  versions,
}: PublishContent) => ({
  title,
  language,
  transcript,
  versions: versions as unknown as Json,
});

export const toStoredPosts = (set: PublishSet): Stored<PublishContent> => ({
  revision: set.revision,
  content: publishContentOf(set),
});

/** Everything of the account's own, a page at a time: the database hands out 1000 rows at most. */
export const listPosts = async (): Promise<PublishSet[]> => {
  const sets: PublishSet[] = [];
  const pageSize = 500;
  for (let from = 0; ; from += pageSize) {
    const { data } = await askCloud((cloud) =>
      cloud
        .from('publish_sets')
        .select('*')
        .is('team_id', null)
        .order('updated_at', { ascending: false })
        .order('id')
        .range(from, from + pageSize - 1),
    );
    sets.push(...data.map(toSet));
    if (data.length < pageSize) return sets;
  }
};

const openStorage = (team: Workspace): PostStorage => {
  const storage: PostStorage = {
    listTranscripts: async () => {
      const { data } = await askCloud((cloud) =>
        inWorkspace(
          cloud
            .from('publish_sets')
            .select('client_id, title, language, updated_at'),
          team,
        )
          .is('script_id', null)
          .order('updated_at', { ascending: false }),
      );
      return data.map((row) => ({
        id: row.client_id,
        title: row.title,
        language: row.language as HookLanguage,
        updatedAt: row.updated_at,
      }));
    },

    load: async ({ kind, id }) => {
      const { data } = await askCloud((cloud) =>
        inWorkspace(cloud.from('publish_sets').select('*'), team).eq(
          kind === 'script' ? 'script_id' : 'client_id',
          id,
        ),
      );
      if (data[0]) return toSet(data[0]);
      if (kind === 'script') return null;
      throw new CloudError('missing');
    },

    save: async (source, revision, content) => {
      const { kind, id } = source;
      const { data } = await askCloud((cloud) =>
        revision === 0 && kind === 'script'
          ? cloud
              .from('publish_sets')
              .upsert(
                [{ ...toColumns(content), ...ownedBy(team), script_id: id }],
                {
                  onConflict: 'script_id',
                  ignoreDuplicates: true,
                },
              )
              .select()
          : inWorkspace(
              cloud.from('publish_sets').update(toColumns(content)),
              team,
            )
              .eq(kind === 'script' ? 'script_id' : 'client_id', id)
              .eq('revision', revision)
              .select(),
      );
      if (data[0]) return toSet(data[0]);
      const newest = await storage.load(source);
      // A script's texts only disappear together with the script.
      if (!newest) throw new CloudError('missing');
      if (newest.revision === revision) throw new CloudError('refused');
      throw new NewerVersion(toStoredPosts(newest));
    },

    start: async (id, content) => {
      await askCloud((cloud) =>
        cloud
          .from('publish_sets')
          .upsert(
            [{ ...toColumns(content), ...ownedBy(team), client_id: id }],
            {
              onConflict: uniqueIn(team, 'client_id'),
              ignoreDuplicates: true,
            },
          ),
      );
      const set = await storage.load({ kind: 'transcript', id });
      if (!set) throw new CloudError('missing');
      return set;
    },

    remove: async (id) => {
      const { data } = await askCloud((cloud) =>
        inWorkspace(cloud.from('publish_sets').delete(), team)
          .eq('client_id', id)
          .select('id'),
      );
      expectRemoved(team, data);
    },
  };
  return storage;
};

export const cloudPosts = openStorage(null);

const teamPosts = new Map<string, PostStorage>();
/** The post texts of a team, or one's own without one. Always the same object. */
export const postsOf = (team: Workspace): PostStorage => {
  if (!team) return cloudPosts;
  const storage = teamPosts.get(team) ?? openStorage(team);
  teamPosts.set(team, storage);
  return storage;
};

/** A guest's set, with the name its script has in both places. */
export interface PostCopy {
  set: PublishSet;
  scriptClientId: string | null;
}

/**
 * For copying a guest's texts into an account: how many were new. A script
 * that has texts there already keeps them. Copy the scripts first.
 */
export const addPostCopies = async (copies: PostCopy[]): Promise<number> => {
  const names = copies.flatMap(({ scriptClientId }) => scriptClientId ?? []);
  const { data: scripts } =
    names.length > 0
      ? await askCloud((cloud) =>
          cloud
            .from('scripts')
            .select('id, client_id')
            .is('team_id', null)
            .in('client_id', names),
        )
      : { data: [] };
  const ids = new Map(scripts.map((row) => [row.client_id, row.id]));
  const rowOf = ({ set, scriptClientId }: PostCopy) => ({
    ...toColumns(set),
    client_id: set.id,
    script_id: ids.get(scriptClientId ?? '') ?? null,
    created_at: set.createdAt,
  });
  const isUsable = ({ set, scriptClientId }: PostCopy): boolean =>
    set.scriptId === null || ids.has(scriptClientId ?? '');
  const usable = copies.filter(isUsable);
  // The database refuses these as duplicates for one of two reasons, so they
  // are told apart before asking: by their script, or by their own id.
  const add = async (
    items: PostCopy[],
    onConflict: 'script_id' | 'user_id,client_id',
  ): Promise<number> => {
    if (items.length === 0) return 0;
    const { data } = await askCloud((cloud) =>
      cloud
        .from('publish_sets')
        .upsert(items.map(rowOf), { onConflict, ignoreDuplicates: true })
        .select('id'),
    );
    return data.length;
  };
  return (
    (await add(
      usable.filter(({ set }) => set.scriptId !== null),
      'script_id',
    )) +
    (await add(
      usable.filter(({ set }) => set.scriptId === null),
      'user_id,client_id',
    ))
  );
};
