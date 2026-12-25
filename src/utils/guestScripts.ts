import { CloudError } from '../services/cloud';
import { ScriptConflict, type ScriptStorage } from '../services/scriptService';
import type { Script, ScriptVersion } from '../types/scripts';
import { guestCalendarStore } from './guestCalendar';
import { removeGuestPosts } from './guestPosts';
import { removeGuestProduction } from './guestProductions';
import { removeGuestScriptResearch } from './guestResearch';
import { createId, createLocalStore } from './localStore';
import { contentOf, isRecord, parseScript, parseVersion } from './scripts';

/** A guest's scripts, in this browser only. */
export const guestScriptLimit = 50;
const versionsPerScript = 10;
/** All versions share the browser's few megabytes with everything else. */
const versionLimit = 60;

export const guestScriptsStore = createLocalStore(
  'hooklab_scripts',
  (value): Script[] =>
    Array.isArray(value)
      ? value.flatMap((item) => parseScript(item) ?? []).slice(0, 100)
      : [],
);

type StoredVersion = ScriptVersion & { scriptId: string };

export const guestVersionsStore = createLocalStore(
  'hooklab_script_versions',
  (value): StoredVersion[] =>
    Array.isArray(value)
      ? value.flatMap((item) => {
          const version = parseVersion(item);
          return version && isRecord(item) && typeof item.scriptId === 'string'
            ? [{ ...version, scriptId: item.scriptId }]
            : [];
        })
      : [],
);

const full = (): CloudError =>
  new CloudError(
    'full',
    "This browser's storage is full, so the script isn't saved. Copy it somewhere, or delete an old script.",
  );

const find = (id: string): Script => {
  const script = guestScriptsStore.get().find((item) => item.id === id);
  if (!script) throw new CloudError('missing');
  return script;
};

/** Throws when the browser refused, so the editor never claims "saved". */
const keep = (change: (scripts: Script[]) => Script[]): void => {
  const before = guestScriptsStore.get();
  if (guestScriptsStore.set(change)) return;
  // Older versions are worth less than the text being written.
  guestVersionsStore.set((versions) => versions.slice(0, 5));
  if (guestScriptsStore.set(change(before))) return;
  throw full();
};

const replace = (script: Script): Script => {
  keep((scripts) => [script, ...scripts.filter(({ id }) => id !== script.id)]);
  return script;
};

// Every method answers with a promise, also when it fails, like the cloud does.
const later = <T>(work: () => T): Promise<T> =>
  new Promise((resolve) => resolve(work()));

export const guestScripts: ScriptStorage = {
  list: () =>
    later(() =>
      [...guestScriptsStore.get()].sort((a, b) =>
        b.updatedAt.localeCompare(a.updatedAt),
      ),
    ),

  load: (id) => later(() => find(id)),

  create: (script) =>
    later(() => {
      const scripts = guestScriptsStore.get();
      const known = scripts.find(
        ({ clientId }) => clientId === script.clientId,
      );
      if (known) return known;
      if (scripts.length >= guestScriptLimit) {
        throw new CloudError(
          'full',
          `This browser keeps ${guestScriptLimit} scripts. Export or delete one first.`,
        );
      }
      const now = new Date().toISOString();
      return replace({
        ...script,
        id: script.clientId,
        projectId: null,
        revision: 1,
        createdAt: now,
        updatedAt: now,
      });
    }),

  save: (id, revision, content) =>
    later(() => {
      const current = find(id);
      if (current.revision !== revision) throw new ScriptConflict(current);
      return replace({
        ...current,
        ...contentOf(content),
        revision: revision + 1,
        updatedAt: new Date().toISOString(),
      });
    }),

  // Projects need an account.
  setProject: (id) => later(() => find(id)),

  remove: (id) =>
    later(() => {
      keep((scripts) => scripts.filter((script) => script.id !== id));
      guestVersionsStore.set((versions) =>
        versions.filter(({ scriptId }) => scriptId !== id),
      );
      removeGuestProduction(id);
      removeGuestPosts(id);
      // The day stays planned; only the link to the script goes, as in an account.
      guestCalendarStore.set((entries) =>
        entries.map((entry) =>
          entry.scriptId === id ? { ...entry, scriptId: null } : entry,
        ),
      );
      removeGuestScriptResearch(id);
    }),

  listVersions: (id) =>
    later(() =>
      guestVersionsStore.get().filter(({ scriptId }) => scriptId === id),
    ),

  addVersion: (id, reason, content) =>
    later(() => {
      const version: StoredVersion = {
        id: createId(),
        scriptId: id,
        reason,
        content: contentOf(content),
        createdAt: new Date().toISOString(),
      };
      const isKept = guestVersionsStore.set((versions) => {
        const own = versions
          .filter(({ scriptId }) => scriptId === id)
          .slice(0, versionsPerScript - 1);
        const others = versions.filter(({ scriptId }) => scriptId !== id);
        return [version, ...own, ...others].slice(0, versionLimit);
      });
      if (!isKept) throw full();
    }),
};
