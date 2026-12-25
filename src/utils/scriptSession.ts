import { CloudError, cloudMessage } from '../services/cloud';
import { ScriptConflict, type ScriptStorage } from '../services/scriptService';
import type {
  Script,
  ScriptContent,
  ScriptVersion,
  VersionReason,
} from '../types/scripts';
import { createLocalStore } from './localStore';
import { contentOf, isRecord, parseScript, sameContent } from './scripts';

/**
 * One open script: what is on screen, what is saved, and what to do when the
 * two differ. It has no React in it, so losing work can be tested directly.
 *
 * - Every change goes into this browser at once and to storage a moment later.
 * - A save names the revision it started from. When someone saved in between,
 *   nothing is overwritten: the creator chooses, and the other text is kept as
 *   an earlier version.
 */
export type SaveStatus = 'saved' | 'unsaved' | 'saving' | 'failed' | 'conflict';

export interface SessionState {
  script: Script;
  status: SaveStatus;
  /** Why saving failed, in words for the creator. */
  problem: string | null;
  /** The text saved somewhere else, while the creator has to choose. */
  theirs: Script | null;
  /** Unsaved work from an earlier visit was put back. */
  recovered: boolean;
  /** The stored script was deleted while it was open here. */
  gone: boolean;
  /** Changes couldn't be kept in this browser either: closing loses them. */
  atRisk: boolean;
}

interface Unsaved {
  script: Script;
  /** The saved text the changes were made on. */
  base: ScriptContent;
}

const unsavedLimit = 10;

/** Changes that haven't reached storage yet, newest first. Never uploaded as is. */
export const unsavedScriptsStore = createLocalStore(
  'hooklab_unsaved_scripts',
  (value): Unsaved[] =>
    Array.isArray(value)
      ? value.flatMap((item) => {
          if (!isRecord(item)) return [];
          const script = parseScript(item.script);
          const base = parseScript({ ...(item.base as object), id: 'base' });
          return script && base ? [{ script, base: contentOf(base) }] : [];
        })
      : [],
);

const remember = (entry: Unsaved): boolean =>
  unsavedScriptsStore.set((entries) =>
    [
      entry,
      ...entries.filter(({ script }) => script.id !== entry.script.id),
    ].slice(0, unsavedLimit),
  );
const forget = (id: string): void => {
  if (unsavedScriptsStore.get().some(({ script }) => script.id === id)) {
    unsavedScriptsStore.set((entries) =>
      entries.filter(({ script }) => script.id !== id),
    );
  }
};

export interface ScriptSession {
  getState: () => SessionState;
  subscribe: (listener: () => void) => () => void;
  /** Changes the text on screen. Saved a moment later. */
  change: (change: (script: Script) => Script) => void;
  /**
   * Keeps the present text as an earlier version, then replaces it. Without the
   * version nothing is replaced.
   */
  replace: (
    reason: VersionReason,
    change: (script: Script) => Script,
  ) => Promise<boolean>;
  restore: (version: ScriptVersion) => Promise<boolean>;
  /** Saves now. True when everything on screen is stored. */
  flush: () => Promise<boolean>;
  /** After a conflict: keep what is on screen, or what was saved elsewhere. */
  resolve: (keep: 'mine' | 'theirs') => Promise<boolean>;
  /** Takes over what storage says, when nothing here is unsaved. */
  refresh: (script: Script) => void;
  /** After close(), starts saving again. A new session is already open. */
  open: () => void;
  close: () => void;
  /** The script was deleted here: nothing of it is saved or kept. */
  abandon: () => void;
}

export const openScriptSession = (
  stored: Script,
  storage: ScriptStorage,
  options: {
    /** False once someone else uses the app: nothing may be saved then. */
    isOwner: () => boolean;
    onSaved?: (script: Script) => void;
    onVersion?: () => void;
    delay?: number;
    retryDelay?: number;
  },
): ScriptSession => {
  const {
    isOwner,
    onSaved,
    onVersion,
    delay = 800,
    retryDelay = 6000,
  } = options;
  const listeners = new Set<() => void>();
  let base = contentOf(stored);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running: Promise<boolean> | null = null;
  let closed = false;
  let state: SessionState = {
    script: stored,
    status: 'saved',
    problem: null,
    theirs: null,
    recovered: false,
    gone: false,
    atRisk: false,
  };

  const set = (next: Partial<SessionState>): void => {
    state = { ...state, ...next };
    listeners.forEach((listener) => listener());
  };
  const later = (wait: number): void => {
    clearTimeout(timer);
    if (!closed) timer = setTimeout(() => void flush(), wait);
  };
  const isSaved = (): boolean => sameContent(state.script, base);

  const accept = (saved: Script): void => {
    base = contentOf(saved);
    const script = {
      ...state.script,
      projectId: saved.projectId,
      revision: saved.revision,
      updatedAt: saved.updatedAt,
    };
    const done = sameContent(script, base);
    if (done) forget(script.id);
    set({
      script,
      status: done ? 'saved' : 'unsaved',
      problem: null,
      gone: false,
      atRisk: !done && !remember({ script, base }),
    });
    onSaved?.(saved);
  };

  const saveOnce = async (): Promise<boolean> => {
    if (state.status === 'conflict') return false;
    if (isSaved()) {
      forget(state.script.id);
      if (state.status !== 'saved') set({ status: 'saved', problem: null });
      return true;
    }
    if (!isOwner()) return false;
    const { id, revision } = state.script;
    const sent = contentOf(state.script);
    set({ status: 'saving' });
    try {
      const saved = await storage.save(id, revision, sent);
      if (!isOwner()) return false;
      accept(saved);
      return true;
    } catch (error) {
      if (!isOwner()) return false;
      if (error instanceof ScriptConflict) {
        const { newest } = error;
        // Only the project or an identical text changed: nothing to decide.
        if (sameContent(newest, base) || sameContent(newest, sent)) {
          accept(newest);
          return true;
        }
        set({ status: 'conflict', theirs: newest, problem: null });
        return false;
      }
      const problem = error instanceof CloudError ? error.problem : 'other';
      set({
        status: 'failed',
        problem: cloudMessage(error),
        gone: problem === 'missing',
      });
      // Only worth repeating when the connection was the problem.
      if (problem === 'offline') later(retryDelay);
      return false;
    }
  };

  const flush = async (): Promise<boolean> => {
    clearTimeout(timer);
    // One save at a time; what was typed meanwhile goes in the next one.
    while (running) await running;
    running = saveOnce();
    const ok = await running;
    running = null;
    return ok && !isSaved() ? flush() : ok;
  };

  const change: ScriptSession['change'] = (apply) => {
    const script = apply(state.script);
    if (script === state.script) return;
    set({
      script,
      status:
        state.status === 'conflict'
          ? 'conflict'
          : sameContent(script, base)
            ? 'saved'
            : 'unsaved',
      recovered: false,
    });
    if (!isOwner()) return;
    if (isSaved()) forget(script.id);
    const atRisk = !isSaved() && !remember({ script, base });
    if (atRisk !== state.atRisk) set({ atRisk });
    if (state.status !== 'conflict') later(delay);
  };

  const keepVersion = async (
    reason: VersionReason,
    content: ScriptContent,
  ): Promise<boolean> => {
    if (!isOwner()) return false;
    try {
      await storage.addVersion(state.script.id, reason, content);
      onVersion?.();
      return true;
    } catch (error) {
      set({
        problem: `The current text couldn't be kept as a version, so nothing was replaced. ${cloudMessage(error)}`,
      });
      return false;
    }
  };

  const replace: ScriptSession['replace'] = async (reason, apply) => {
    if (!(await keepVersion(reason, state.script))) return false;
    // Applied to the newest text, not to the one from before the wait.
    change(apply);
    return true;
  };

  // What an earlier visit couldn't save.
  const waiting = unsavedScriptsStore
    .get()
    .find(({ script }) => script.id === stored.id);
  if (waiting && !sameContent(waiting.script, stored)) {
    const script = { ...stored, ...contentOf(waiting.script) };
    if (sameContent(waiting.base, stored)) {
      state = { ...state, script, status: 'unsaved', recovered: true };
    } else {
      state = {
        ...state,
        script,
        status: 'conflict',
        theirs: stored,
        recovered: true,
      };
    }
  } else if (waiting) {
    forget(stored.id);
  }

  const onOnline = (): void => {
    if (state.status === 'failed') void flush();
  };
  const open = (): void => {
    closed = false;
    globalThis.window?.addEventListener('online', onOnline);
    if (state.status === 'unsaved') later(delay);
  };
  open();

  return {
    getState: () => state,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    change,
    replace,
    restore: (version) =>
      replace('restore', (script) => ({ ...script, ...version.content })),
    flush,
    resolve: async (keep) => {
      const { theirs, script } = state;
      if (!theirs) return true;
      const loser = keep === 'mine' ? theirs : script;
      if (!(await keepVersion('conflict', loser))) return false;
      base = contentOf(theirs);
      const kept = keep === 'mine' ? state.script : theirs;
      set({
        script: { ...theirs, ...contentOf(kept) },
        status: 'unsaved',
        theirs: null,
        problem: null,
        recovered: false,
      });
      return flush();
    },
    refresh: (script) => {
      if (script.id !== state.script.id || running) return;
      if (script.revision <= state.script.revision || !isSaved()) return;
      base = contentOf(script);
      set({ script });
    },
    open,
    abandon: () => {
      closed = true;
      clearTimeout(timer);
      base = contentOf(state.script);
      forget(state.script.id);
    },
    close: () => {
      closed = true;
      clearTimeout(timer);
      globalThis.window?.removeEventListener('online', onOnline);
      if (!isSaved()) void flush();
    },
  };
};
