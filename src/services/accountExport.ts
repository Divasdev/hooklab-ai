import { buildBackup } from '../utils/backup';
import {
  listHistory,
  listSavedHooks,
  loadHistoryEntry,
} from './cloudHooksService';
import { loadDna, loadPreferences, loadProfile } from './profileService';
import { listProjectHooks, listProjects } from './projectService';

/** Runs a few at a time, so a big workspace doesn't flood the connection. */
const mapSlowly = async <T, R>(
  items: T[],
  work: (item: T) => Promise<R>,
): Promise<R[]> => {
  const results: R[] = [];
  for (let start = 0; start < items.length; start += 5) {
    results.push(
      ...(await Promise.all(items.slice(start, start + 5).map(work))),
    );
  }
  return results;
};

const listAllHistory = async () => {
  const entries = [];
  for (;;) {
    const page = await listHistory(entries.length);
    entries.push(...page);
    if (page.length === 0) return entries;
  }
};

/** Everything the account holds, and what this browser keeps for it. */
export const buildAccountExport = async (
  userId: string,
  email: string,
): Promise<string> => {
  const [profile, creatorDna, preferences, projects, savedHooks, history] =
    await Promise.all([
      loadProfile(userId),
      loadDna(userId),
      loadPreferences(userId),
      listProjects(),
      listSavedHooks(),
      listAllHistory(),
    ]);
  const { data: onThisDevice } = JSON.parse(buildBackup()) as {
    data: unknown;
  };
  return JSON.stringify(
    {
      app: 'hooklab-account',
      version: 1,
      savedAt: new Date().toISOString(),
      account: { email, name: profile.name },
      creatorDna,
      preferences: {
        theme: preferences.theme,
        platform: preferences.platform,
        language: preferences.language,
        hookWindow: preferences.hookWindow,
        saveHistory: preferences.saveHistory,
      },
      projects: await mapSlowly(projects, async (project) => ({
        ...project,
        hooks: await listProjectHooks(project.id),
      })),
      savedHooks,
      history: await mapSlowly(history, ({ id }) => loadHistoryEntry(id)),
      onThisDevice,
    },
    null,
    2,
  );
};
