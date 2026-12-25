import type { Insert, Row, Update } from '../types/database';
import type {
  DayNumbers,
  PostedVideo,
  ResultsChange,
  VideoChange,
} from '../types/results';
import { parseVideo } from '../utils/results';
import { askCloud, CloudError } from './cloud';
import { inWorkspace } from './workspace';

/**
 * Where posted videos and their numbers are kept: in the account, or in this
 * browser (utils/browserResults). The id the app uses is the row's client_id.
 */
export interface ResultsStorage {
  list: () => Promise<PostedVideo[]>;
  /** Doing the same change twice is harmless, so a broken-off one can go on. */
  apply: (change: ResultsChange) => Promise<void>;
}

const pageSize = 1000;

const inGroups = <T>(items: readonly T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, index) =>
    items.slice(index * size, (index + 1) * size),
  );

const groupBy = <T>(
  items: readonly T[],
  keyOf: (item: T) => string,
): Map<string, T[]> => {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const group = groups.get(keyOf(item));
    if (group) group.push(item);
    else groups.set(keyOf(item), [item]);
  }
  return groups;
};

/** Every row of a table, a page at a time. */
const listAll = async <T>(
  page: (from: number, to: number) => Promise<T[]>,
): Promise<T[]> => {
  const rows: T[] = [];
  for (;;) {
    const next = await page(rows.length, rows.length + pageSize - 1);
    rows.push(...next);
    if (next.length < pageSize) return rows;
  }
};

const toNumbers = (row: Row<'metric_snapshots'>) => ({
  day: row.measured_on,
  source: row.source,
  views: row.views,
  likes: row.likes,
  comments: row.comments,
  shares: row.shares,
  saves: row.saves,
  followers: row.followers,
  watchSeconds: row.watch_seconds,
  watchedPercent: row.watched_percent,
});

const toVideo = (
  row: Row<'posted_videos'>,
  numbers: unknown[],
): PostedVideo[] => {
  const video = parseVideo({
    id: row.client_id,
    title: row.title,
    platform: row.platform,
    day: row.posted_on,
    url: row.url,
    hook: row.hook,
    framework: row.framework,
    purpose: row.purpose,
    seconds: row.seconds,
    verdict: row.verdict,
    projectId: row.project_id,
    scriptId: row.script_id,
    entryId: row.calendar_entry_id,
    createdAt: Date.parse(row.created_at),
    numbers,
  });
  return video ? [video] : [];
};

/** Only what is given: a field that is left out stays as it was. */
const toColumns = (change: VideoChange): Update<'posted_videos'> => ({
  title: change.title?.trim(),
  platform: change.platform,
  posted_on: change.day,
  url: change.url,
  hook: change.hook,
  framework: change.framework,
  purpose: change.purpose,
  seconds: change.seconds,
  verdict: change.verdict,
  project_id: change.projectId,
  script_id: change.scriptId,
  calendar_entry_id: change.entryId,
});

const toRow = (video: PostedVideo): Insert<'posted_videos'> => ({
  ...(toColumns(video) as Insert<'posted_videos'>),
  client_id: video.id,
  created_at: new Date(video.createdAt || Date.now()).toISOString(),
});

const toSnapshot = (
  videoId: string,
  numbers: DayNumbers,
): Insert<'metric_snapshots'> => ({
  video_id: videoId,
  measured_on: numbers.day,
  source: numbers.source,
  views: numbers.views,
  likes: numbers.likes,
  comments: numbers.comments,
  shares: numbers.shares,
  saves: numbers.saves,
  followers: numbers.followers,
  watch_seconds: numbers.watchSeconds,
  watched_percent: numbers.watchedPercent,
});

/** The ids out of these that this account still has. */
const existing = async (
  ids: Array<string | null>,
  find: (ids: string[]) => Promise<string[]>,
): Promise<Set<string | null>> => {
  const wanted = [...new Set(ids.filter((id) => id !== null))];
  const found = await Promise.all(inGroups(wanted, 100).map(find));
  return new Set(found.flat());
};
const findRows =
  (table: 'projects' | 'scripts') =>
  async (ids: string[]): Promise<string[]> => {
    const { data } = await askCloud((cloud) =>
      inWorkspace(cloud.from(table).select('id'), null).in('id', ids),
    );
    return data.map(({ id }) => id);
  };
const findEntries = async (ids: string[]): Promise<string[]> => {
  const { data } = await askCloud((cloud) =>
    inWorkspace(cloud.from('calendar_entries').select('client_id'), null).in(
      'client_id',
      ids,
    ),
  );
  return data.map((row) => row.client_id);
};

/** Without the links to what was deleted meanwhile. */
const withoutDeadLinks = async (
  videos: PostedVideo[],
): Promise<PostedVideo[]> => {
  const [projects, scripts, entries] = await Promise.all([
    existing(
      videos.map(({ projectId }) => projectId),
      findRows('projects'),
    ),
    existing(
      videos.map(({ scriptId }) => scriptId),
      findRows('scripts'),
    ),
    existing(
      videos.map(({ entryId }) => entryId),
      findEntries,
    ),
  ]);
  return videos.map((video) => ({
    ...video,
    projectId: projects.has(video.projectId) ? video.projectId : null,
    scriptId: scripts.has(video.scriptId) ? video.scriptId : null,
    entryId: entries.has(video.entryId) ? video.entryId : null,
  }));
};

const storeVideos = async (
  videos: PostedVideo[],
  ignoreDuplicates: boolean,
): Promise<number> => {
  const store = async (rows: PostedVideo[]): Promise<number> => {
    const { data } = await askCloud((cloud) =>
      cloud
        .from('posted_videos')
        .upsert(rows.map(toRow), {
          onConflict: 'user_id,client_id',
          ignoreDuplicates,
        })
        .select('id'),
    );
    return data.length;
  };
  let count = 0;
  for (const group of inGroups(videos, 200)) {
    try {
      count += await store(group);
    } catch (error) {
      if (!(error instanceof CloudError) || error.problem !== 'missing') {
        throw error;
      }
      count += await store(await withoutDeadLinks(group));
    }
  }
  return count;
};

const storeNumbers = async (
  items: Array<{ videoId: string; numbers: DayNumbers }>,
  ignoreDuplicates: boolean,
): Promise<void> => {
  for (const group of inGroups(items, 500)) {
    await askCloud((cloud) =>
      cloud.from('metric_snapshots').upsert(
        group.map(({ videoId, numbers }) => toSnapshot(videoId, numbers)),
        { onConflict: 'user_id,video_id,measured_on', ignoreDuplicates },
      ),
    );
  }
};

const numbersOf = (videos: readonly PostedVideo[]) =>
  videos.flatMap(({ id, numbers }) =>
    numbers.map((item) => ({ videoId: id, numbers: item })),
  );

export const cloudResults: ResultsStorage = {
  list: async () => {
    const [videos, snapshots] = await Promise.all([
      listAll(async (from, to) => {
        const { data } = await askCloud((cloud) =>
          cloud
            .from('posted_videos')
            .select('*')
            .order('created_at')
            .order('id')
            .range(from, to),
        );
        return data;
      }),
      listAll(async (from, to) => {
        const { data } = await askCloud((cloud) =>
          cloud
            .from('metric_snapshots')
            .select('*')
            .order('video_id')
            .order('measured_on')
            .range(from, to),
        );
        return data;
      }),
    ]);
    const numbers = groupBy(snapshots, ({ video_id: id }) => id);
    return videos.flatMap((row) =>
      toVideo(row, (numbers.get(row.client_id) ?? []).map(toNumbers)),
    );
  },

  apply: async ({ put = [], edit = [], ...change }) => {
    // Videos before their numbers: when it breaks off, no number is homeless.
    await storeVideos(put, false);
    await storeNumbers([...numbersOf(put), ...(change.numbers ?? [])], false);
    for (const group of inGroups(edit, 5)) {
      await Promise.all(
        group.map(({ id, fields }) =>
          askCloud((cloud) =>
            cloud
              .from('posted_videos')
              .update(toColumns(fields))
              .eq('client_id', id)
              .select('id')
              .single(),
          ),
        ),
      );
    }
    const days = groupBy(change.dropNumbers ?? [], ({ day }) => day);
    for (const [day, items] of days) {
      for (const group of inGroups(items, 100)) {
        await askCloud((cloud) =>
          cloud
            .from('metric_snapshots')
            .delete()
            .eq('measured_on', day)
            .in(
              'video_id',
              group.map(({ videoId }) => videoId),
            ),
        );
      }
    }
    for (const group of inGroups(change.remove ?? [], 100)) {
      await askCloud((cloud) =>
        cloud.from('posted_videos').delete().in('client_id', group),
      );
    }
  },
};

/** Adds copies. A video the account has already stays as it is there. */
export const addToAccount = async (videos: PostedVideo[]): Promise<number> => {
  const added = await storeVideos(videos, true);
  await storeNumbers(numbersOf(videos), true);
  return added;
};

/** A guest's video, with the name its script has in both places. */
export interface ResultCopy {
  video: PostedVideo;
  scriptClientId: string | null;
}

/** For copying a guest's results. Its scripts have other ids in the account. */
export const adoptCopies = async (
  copies: ResultCopy[],
): Promise<PostedVideo[]> => {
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
  return copies.map(({ video, scriptClientId }) => ({
    ...video,
    projectId: null,
    scriptId: ids.get(scriptClientId ?? '') ?? null,
  }));
};
