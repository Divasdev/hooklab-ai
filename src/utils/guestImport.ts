import { historyStore } from '../hooks/useHistory';
import { getAccountId, scopedKey } from '../lib/accountScope';
import { CloudError } from '../services/cloud';
import { addEntryCopies, type EntryCopy } from '../services/calendarService';
import { addHistory, addSavedHooks } from '../services/cloudHooksService';
import { addIdeas } from '../services/ideaService';
import { addPostCopies, type PostCopy } from '../services/postService';
import { addSourceCopies, type SourceCopy } from '../services/researchService';
import {
  addToAccount,
  adoptCopies,
  type ResultCopy,
} from '../services/resultsService';
import { addScripts, type ScriptCopy } from '../services/scriptService';
import type { PlanEntry } from '../types/calendar';
import type { HistoryEntry } from '../types/hooks';
import type { CreatorProfile } from '../types/creator';
import type { Production } from '../types/production';
import type { PostedVideo } from '../types/results';
import type { Script } from '../types/scripts';
import {
  addToBrowser,
  browserResultsStore,
  settledResultsStore,
  videoFromPosted,
} from './browserResults';
import { guestCalendarStore, settledWeekStore } from './guestCalendar';
import { guestPostsStore } from './guestPosts';
import { guestProductionsStore } from './guestProductions';
import { guestResearchStore } from './guestResearch';
import { guestScriptsStore, guestVersionsStore } from './guestScripts';
import { createLocalStore, type LocalStore } from './localStore';
import { entryFromVideo } from './planEntries';
import { parseSavedHooks, savedHooksKey, type SavedHook } from './savedHooks';
import {
  parseProfile,
  profileStore,
  resultsStore,
  savedIdeasStore,
  weekStore,
  type SavedIdea,
} from './workspace';

/**
 * Copies what a guest made in this browser into the account that asks for it.
 * The guest's copy is never changed. Copying twice is harmless: the database
 * keeps one of each.
 */

/** Ids already copied, whoever did it. Belongs to the browser, not an account. */
const copiedKey = 'hooklab_guest_copied';

const readCopied = (): Set<string> => {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(copiedKey) ?? '[]');
    return new Set(Array.isArray(ids) ? (ids as string[]) : []);
  } catch {
    return new Set();
  }
};
const rememberCopied = (ids: string[]): void => {
  try {
    localStorage.setItem(
      copiedKey,
      JSON.stringify([...new Set([...readCopied(), ...ids])].slice(-2000)),
    );
  } catch {
    /* It would only be offered again, and copying again is harmless. */
  }
};

export interface GuestWork {
  hooks: SavedHook[];
  history: HistoryEntry[];
  ideas: SavedIdea[];
  scripts: Array<ScriptCopy & { mark: string }>;
  posts: PostCopy[];
  calendar: EntryCopy[];
  research: Array<SourceCopy & { scriptTitle: string }>;
  results: ResultCopy[];
}

/** A script keeps changing, so having copied it once is about that text only. */
const textMark = ({ id, revision }: Script): string => `${id}@${revision}`;
/** Its filming notes change by themselves, also after the text was copied. */
const scriptMark = (script: Script, notes: Production | undefined): string =>
  `${textMark(script)}${notes ? `+${notes.revision}` : ''}`;

/** Reads what a guest stored, whoever is signed in now. */
const read = <T>(store: LocalStore<T>, key = store.key): T => {
  try {
    return store.parse(JSON.parse(localStorage.getItem(key) ?? 'null'));
  } catch {
    return store.parse(null);
  }
};

/** The guest's calendar, and a week plan from before there was one. */
const readCalendar = (): PlanEntry[] => {
  const entries = read(guestCalendarStore);
  const settled = new Set([
    ...read(settledWeekStore),
    ...entries.map(({ id }) => id),
  ]);
  const oldWeek = (read(weekStore)?.videos ?? []).map(entryFromVideo);
  return [...entries, ...oldWeek.filter(({ id }) => !settled.has(id))];
};

/** The guest's posted videos, and posted hooks from before there were any. */
const readResults = (): PostedVideo[] => {
  const videos = read(browserResultsStore);
  const settled = new Set([
    ...read(settledResultsStore),
    ...videos.map(({ id }) => id),
  ]);
  const older = read(resultsStore).map((hook) => videoFromPosted(hook));
  return [...videos, ...older.filter(({ id }) => !settled.has(id))];
};

/**
 * What the guest made that nobody has copied yet. Work one account already took
 * is not offered to the next person on this computer.
 */
export const findGuestWork = (): GuestWork => {
  const copied = readCopied();
  const isNew = ({ id }: { id: string }): boolean => !copied.has(id);
  const readHooks = (): SavedHook[] => {
    try {
      return parseSavedHooks(localStorage.getItem(savedHooksKey));
    } catch {
      return [];
    }
  };
  // Before accounts could hold ideas, theirs were kept in this browser too.
  const account = getAccountId();
  const ownIdeas = account
    ? read(savedIdeasStore, scopedKey(savedIdeasStore.key, account))
    : [];
  const ideas = [...ownIdeas, ...read(savedIdeasStore)].filter(isNew);
  const versions = read(guestVersionsStore);
  const productions = read(guestProductionsStore);
  const copiedTexts = [...copied].map((mark) => mark.split('+')[0]);
  const guestScripts = read(guestScriptsStore);
  const nameOf = (scriptId: string | null): string | null =>
    guestScripts.find(({ id }) => id === scriptId)?.clientId ?? null;
  const scripts = guestScripts.flatMap((script) => {
    const notes = productions.find(({ scriptId }) => scriptId === script.id);
    const mark = scriptMark(script, notes);
    if (copied.has(mark)) return [];
    // Changed since it was copied: the newer text arrives as its own script,
    // because the first copy may have been worked on as well.
    const isNewText =
      copiedTexts.some((text) => text.startsWith(`${script.id}@`)) &&
      !copiedTexts.includes(textMark(script));
    return [
      {
        mark,
        script: isNewText
          ? { ...script, clientId: `${script.clientId}-${script.revision}` }
          : script,
        versions: versions.filter(({ scriptId }) => scriptId === script.id),
        production: notes
          ? { plan: notes.plan, progress: notes.progress }
          : null,
      },
    ];
  });
  return {
    hooks: readHooks().filter(isNew),
    history: read(historyStore).filter(isNew),
    ideas: ideas.filter(
      ({ id }, index) => ideas.findIndex((idea) => idea.id === id) === index,
    ),
    scripts,
    posts: read(guestPostsStore)
      .filter(isNew)
      .map((set) => ({ set, scriptClientId: nameOf(set.scriptId) }))
      // Texts of a script that is gone belong to nothing.
      .filter(({ set, scriptClientId }) => !set.scriptId || scriptClientId),
    calendar: readCalendar()
      .filter(isNew)
      .map((entry) => ({ entry, scriptClientId: nameOf(entry.scriptId) })),
    research: read(guestResearchStore)
      .filter(isNew)
      .map((source) => ({
        source,
        scriptClientId: nameOf(source.place.id),
        scriptTitle:
          guestScripts.find(({ id }) => id === source.place.id)?.title ?? '',
      })),
    results: readResults()
      .filter(isNew)
      .map((video) => ({
        video,
        scriptClientId:
          guestScripts.find(({ id }) => id === video.scriptId)?.clientId ??
          null,
      })),
  };
};

/** The guest's three setup answers, to start Creator DNA from. */
export const readGuestProfile = (): CreatorProfile | null => {
  try {
    return parseProfile(
      JSON.parse(localStorage.getItem(profileStore.key) ?? 'null'),
    );
  } catch {
    return null;
  }
};

export const countGuestWork = (work: GuestWork): number =>
  work.hooks.length +
  work.history.length +
  work.ideas.length +
  work.scripts.length +
  work.posts.length +
  work.calendar.length +
  work.research.length +
  work.results.length;

/** "2 scripts, 1 idea and 3 saved hooks" */
export const describeGuestWork = (work: GuestWork): string => {
  const parts = (
    [
      [work.scripts.length, 'script', 'scripts'],
      [work.posts.length, 'set of post texts', 'sets of post texts'],
      [work.calendar.length, 'planned video', 'planned videos'],
      [work.results.length, 'posted video', 'posted videos'],
      [work.research.length, 'research note', 'research notes'],
      [work.ideas.length, 'saved idea', 'saved ideas'],
      [work.hooks.length, 'saved hook', 'saved hooks'],
      [work.history.length, 'past run', 'past runs'],
    ] as const
  ).flatMap(([count, one, many]) =>
    count > 0 ? [`${count} ${count === 1 ? one : many}`] : [],
  );
  const last = parts.pop() ?? '';
  return parts.length > 0 ? `${parts.join(', ')} and ${last}` : last;
};

export interface ImportProgress {
  done: number;
  total: number;
}

export interface ImportResult {
  added: number;
  /** Already in the account, so left alone. */
  known: number;
  failed: number;
  /** History is switched off, so runs were not copied. */
  skippedHistory: number;
}

const inGroups = <T>(items: T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, index) =>
    items.slice(index * size, (index + 1) * size),
  );

export const importGuestWork = async (
  work: GuestWork,
  options: {
    saveHistory: boolean;
    /** False keeps results in this browser, where the account has them too. */
    saveResults: boolean;
    onProgress: (progress: ImportProgress) => void;
    /** False once someone else signed in: the rest must not go to them. */
    isStillWanted: () => boolean;
  },
): Promise<ImportResult> => {
  const history = options.saveHistory ? work.history : [];
  const result: ImportResult = {
    added: 0,
    known: 0,
    failed: 0,
    skippedHistory: work.history.length - history.length,
  };
  const total = countGuestWork({ ...work, history });
  let done = 0;
  const failed = new Set<string>();
  options.onProgress({ done, total });

  const copy = async <T>(
    items: T[],
    add: (items: T[]) => Promise<number>,
    markOf: (item: T) => string,
  ): Promise<void> => {
    try {
      const added = await add(items);
      result.added += added;
      result.known += items.length - added;
      rememberCopied(items.map(markOf));
    } catch (error) {
      const isLost =
        error instanceof CloudError &&
        (error.problem === 'offline' || error.problem === 'session');
      if (items.length > 1 && !isLost) {
        // One bad item must not cost the others in its group.
        for (const item of items) await copy([item], add, markOf);
        return;
      }
      result.failed += items.length;
      items.forEach((item) => failed.add(markOf(item)));
    }
    done += items.length;
    options.onProgress({ done, total });
  };

  const copyAll = async <T>(
    items: T[],
    size: number,
    add: (items: T[]) => Promise<number>,
    markOf: (item: T) => string,
  ): Promise<void> => {
    for (const group of inGroups(items, size)) {
      if (options.isStillWanted()) await copy(group, add, markOf);
    }
  };
  const byId = ({ id }: { id: string }): string => id;
  // What took the most work goes first, in case the connection drops.
  await copyAll(work.scripts, 5, addScripts, ({ mark }) => mark);
  // After the scripts they belong to. Where a script didn't arrive, they wait
  // for the next try, or they would come without it.
  const missing = new Set<string | null>(
    work.scripts
      .filter(({ mark }) => failed.has(mark))
      .map(({ script }) => script.clientId),
  );
  const withScript = <T extends { scriptClientId: string | null }>(
    items: T[],
  ): T[] => {
    const ready = items.filter((item) => !missing.has(item.scriptClientId));
    result.failed += items.length - ready.length;
    done += items.length - ready.length;
    options.onProgress({ done, total });
    return ready;
  };
  await copyAll(withScript(work.posts), 10, addPostCopies, ({ set }) => set.id);
  await copyAll(
    withScript(work.calendar),
    50,
    addEntryCopies,
    ({ entry }) => entry.id,
  );
  await copyAll(
    withScript(work.research),
    20,
    addSourceCopies,
    ({ source }) => source.id,
  );
  await copyAll(
    withScript(work.results),
    50,
    async (copies) => {
      const videos = await adoptCopies(copies);
      return options.saveResults ? addToAccount(videos) : addToBrowser(videos);
    },
    ({ video }) => video.id,
  );
  await copyAll(work.ideas, 50, addIdeas, byId);
  await copyAll(work.hooks, 50, addSavedHooks, byId);
  await copyAll(history, 5, addHistory, byId);
  return result;
};

/** What this account answered when it was offered the guest's work. */
export const importChoiceStore = createLocalStore(
  'hooklab_import_choice',
  (value): { separate: boolean; laterUntil: number } => {
    const record = (value ?? {}) as Record<string, unknown>;
    return {
      separate: record.separate === true,
      laterUntil: typeof record.laterUntil === 'number' ? record.laterUntil : 0,
    };
  },
);
