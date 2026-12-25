import type { EntryChange, PlanEntry } from '../types/calendar';
import type { Insert, Json, Row, Update } from '../types/database';
import { parseEntry } from '../utils/planEntries';
import { askCloud, CloudError } from './cloud';
import {
  expectRemoved,
  inWorkspace,
  ownedBy,
  uniqueIn,
  type Workspace,
} from './workspace';

/**
 * Where planned videos are kept: an account's in the database, a guest's in
 * this browser (utils/guestCalendar). The id the app uses is the row's client_id.
 */
export interface CalendarStorage {
  list: () => Promise<PlanEntry[]>;
  /** How many were new. One that is there already stays as it is. */
  add: (entries: PlanEntry[]) => Promise<number>;
  /** Changes what is named and nothing else, so two devices can differ. */
  change: (id: string, change: EntryChange) => Promise<void>;
  remove: (id: string) => Promise<void>;
}

const pageSize = 1000;

const toEntry = (row: Row<'calendar_entries'>): PlanEntry[] => {
  const entry = parseEntry({
    id: row.client_id,
    title: row.title,
    status: row.status,
    platform: row.platform,
    purpose: row.purpose,
    day: row.post_day,
    // The database adds seconds.
    time: row.post_time?.slice(0, 5),
    zone: row.time_zone,
    filmDay: row.film_day,
    filmMinutes: row.film_minutes,
    notes: row.notes,
    idea: row.idea,
    projectId: row.project_id,
    scriptId: row.script_id,
    createdAt: Date.parse(row.created_at),
  });
  return entry ? [entry] : [];
};

/** Only what is given: a field that is left out stays as it was. */
const toColumns = (change: EntryChange): Update<'calendar_entries'> => ({
  title: change.title?.trim(),
  status: change.status,
  platform: change.platform,
  purpose: change.purpose,
  post_day: change.day,
  post_time: change.time,
  time_zone: change.zone,
  film_day: change.filmDay,
  film_minutes: change.filmMinutes,
  notes: change.notes,
  idea: change.idea as unknown as Json | undefined,
  project_id: change.projectId,
  script_id: change.scriptId,
});

const toRow = (entry: PlanEntry): Insert<'calendar_entries'> => ({
  ...(toColumns(entry) as Insert<'calendar_entries'>),
  client_id: entry.id,
  created_at: new Date(entry.createdAt || Date.now()).toISOString(),
});

const insert = async (
  entries: PlanEntry[],
  team: Workspace,
): Promise<number> => {
  const { data } = await askCloud((cloud) =>
    cloud
      .from('calendar_entries')
      .upsert(
        entries.map((entry) => ({ ...toRow(entry), ...ownedBy(team) })),
        { onConflict: uniqueIn(team, 'client_id'), ignoreDuplicates: true },
      )
      .select('id'),
  );
  return data.length;
};

const update = async (
  team: Workspace,
  id: string,
  change: EntryChange,
): Promise<void> => {
  await askCloud((cloud) =>
    inWorkspace(cloud.from('calendar_entries').update(toColumns(change)), team)
      .eq('client_id', id)
      .select('id')
      .single(),
  );
};

const isMissing = (error: unknown): boolean =>
  error instanceof CloudError && error.problem === 'missing';

/** The ids out of these that this account still has. */
const existing = async (
  table: 'projects' | 'scripts',
  ids: Array<string | null>,
): Promise<Set<string | null>> => {
  const wanted = [...new Set(ids.filter((id) => id !== null))];
  if (wanted.length === 0) return new Set();
  const { data } = await askCloud((cloud) =>
    cloud.from(table).select('id').in('id', wanted),
  );
  return new Set(data.map(({ id }) => id));
};

const openStorage = (team: Workspace): CalendarStorage => ({
  list: async () => {
    const entries: PlanEntry[] = [];
    for (let from = 0; ; from += pageSize) {
      const { data } = await askCloud((cloud) =>
        inWorkspace(cloud.from('calendar_entries').select('*'), team)
          .order('created_at')
          .order('id')
          .range(from, from + pageSize - 1),
      );
      entries.push(...data.flatMap(toEntry));
      if (data.length < pageSize) return entries;
    }
  },

  add: async (entries) => {
    if (entries.length === 0) return 0;
    try {
      return await insert(entries, team);
    } catch (error) {
      if (!isMissing(error)) throw error;
      // A script or project was deleted meanwhile; the video is still wanted.
      const [projects, scripts] = await Promise.all([
        existing(
          'projects',
          entries.map(({ projectId }) => projectId),
        ),
        existing(
          'scripts',
          entries.map(({ scriptId }) => scriptId),
        ),
      ]);
      return insert(
        entries.map((entry) => ({
          ...entry,
          projectId: projects.has(entry.projectId) ? entry.projectId : null,
          scriptId: scripts.has(entry.scriptId) ? entry.scriptId : null,
        })),
        team,
      );
    }
  },

  change: async (id, change) => {
    try {
      await update(team, id, change);
    } catch (error) {
      const { projectId = null, scriptId = null } = change;
      if (!isMissing(error) || (!projectId && !scriptId)) throw error;
      // Either the video is gone, or only what it is linked to.
      const [projects, scripts] = await Promise.all([
        existing('projects', [projectId]),
        existing('scripts', [scriptId]),
      ]);
      await update(team, id, {
        ...change,
        ...(projectId && !projects.has(projectId) ? { projectId: null } : {}),
        ...(scriptId && !scripts.has(scriptId) ? { scriptId: null } : {}),
      });
    }
  },

  remove: async (id) => {
    const { data } = await askCloud((cloud) =>
      inWorkspace(cloud.from('calendar_entries').delete(), team)
        .eq('client_id', id)
        .select('id'),
    );
    expectRemoved(team, data);
  },
});

export const cloudCalendar = openStorage(null);

const teamCalendars = new Map<string, CalendarStorage>();
/** The plan of a team, or one's own without one. Always the same object. */
export const calendarOf = (team: Workspace): CalendarStorage => {
  if (!team) return cloudCalendar;
  const storage = teamCalendars.get(team) ?? openStorage(team);
  teamCalendars.set(team, storage);
  return storage;
};

/** A guest's entry, with the name its script has in both places. */
export interface EntryCopy {
  entry: PlanEntry;
  scriptClientId: string | null;
}

/** For copying a guest's calendar. Its scripts have other ids in the account. */
export const addEntryCopies = async (copies: EntryCopy[]): Promise<number> => {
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
  return cloudCalendar.add(
    copies.map(({ entry, scriptClientId }) => ({
      ...entry,
      projectId: null,
      scriptId: ids.get(scriptClientId ?? '') ?? null,
    })),
  );
};
