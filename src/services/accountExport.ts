import { buildBackup } from '../utils/backup';
import { listBillingRecords } from './billingService';
import { cloudCalendar } from './calendarService';
import {
  listHistory,
  listSavedHooks,
  loadHistoryEntry,
} from './cloudHooksService';
import { exportDeals } from './dealService';
import { listIdeas } from './ideaService';
import { listPosts } from './postService';
import { listProductions } from './productionService';
import { loadDna, loadPreferences, loadProfile } from './profileService';
import { listProjectHooks, listProjects } from './projectService';
import { cloudResearch } from './researchService';
import { cloudResults } from './resultsService';
import { cloudScripts } from './scriptService';
import { loadVoiceCopy } from './voiceService';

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
  const [
    profile,
    creatorDna,
    preferences,
    projects,
    scripts,
    savedIdeas,
    savedHooks,
    history,
    productions,
    calendar,
    postTexts,
    research,
    voice,
    results,
    billing,
    brandDeals,
  ] = await Promise.all([
    loadProfile(userId),
    loadDna(userId),
    loadPreferences(userId),
    listProjects(),
    cloudScripts.list(),
    listIdeas(),
    listSavedHooks(),
    listAllHistory(),
    listProductions(),
    cloudCalendar.list(),
    listPosts(),
    cloudResearch.listAll(),
    loadVoiceCopy(userId),
    cloudResults.list(),
    listBillingRecords(),
    exportDeals(),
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
        saveResults: preferences.saveResults,
        timeZone: preferences.timeZone,
      },
      projects: await mapSlowly(projects, async (project) => ({
        ...project,
        hooks: await listProjectHooks(project.id),
      })),
      scripts: await mapSlowly(scripts, async (script) => ({
        ...script,
        versions: await cloudScripts.listVersions(script.id),
        filming:
          productions.find(({ scriptId }) => scriptId === script.id) ?? null,
      })),
      calendar,
      postTexts,
      research,
      voice,
      results,
      billing,
      brandDeals,
      savedIdeas,
      savedHooks,
      history: await mapSlowly(history, ({ id }) => loadHistoryEntry(id)),
      onThisDevice,
    },
    null,
    2,
  );
};
