import { CloudError, cloudMessage } from '../services/cloud';
import type { LocalStore } from './localStore';
import { isSame, mergeChanges } from './mergeChanges';

/**
 * Something that is saved while it is being worked on, like the filming notes
 * of a script. Unlike a script's text (utils/scriptSession), two people or tabs
 * rarely mean the same field, so changes made at once are put together instead
 * of asking which side to keep.
 */
export interface Stored<T> {
  /** 0 when nothing was saved yet. */
  revision: number;
  content: T;
}

/** Someone, perhaps this person in another tab, saved in between. */
export class NewerVersion<T> extends Error {
  constructor(readonly newest: Stored<T>) {
    super('This was changed somewhere else.');
    this.name = 'NewerVersion';
  }
}

/** Fails with NewerVersion when `revision` is no longer the newest. */
export type SaveDocument<T> = (
  id: string,
  revision: number,
  content: T,
) => Promise<Stored<T>>;

export interface Unsaved<T> {
  id: string;
  content: T;
  /** The saved content the changes were made on. */
  base: T;
}

export interface DocumentState<T> {
  content: T;
  status: 'saved' | 'unsaved' | 'saving' | 'failed';
  problem: string | null;
  /** What it belongs to was deleted. */
  gone: boolean;
  /** Changes couldn't be kept in this browser either: closing loses them. */
  atRisk: boolean;
}

export interface DocumentSession<T> {
  getState: () => DocumentState<T>;
  subscribe: (listener: () => void) => () => void;
  change: (change: (content: T) => T) => void;
  /** Saves now. True when everything on screen is stored. */
  flush: () => Promise<boolean>;
  /** Takes in what storage says; anything unsaved here is put on top. */
  refresh: (stored: Stored<T>) => void;
  open: () => void;
  close: () => void;
}

const unsavedLimit = 10;

export const openDocumentSession = <T>(
  id: string,
  stored: Stored<T>,
  {
    save,
    unsaved,
    isOwner,
    onSaved,
    delay = 800,
    retryDelay = 6000,
  }: {
    save: SaveDocument<T>;
    /** Changes that haven't reached storage yet, kept in this browser. */
    unsaved: LocalStore<Unsaved<T>[]>;
    /** False once someone else uses the app: nothing may be saved then. */
    isOwner: () => boolean;
    onSaved?: (stored: Stored<T>) => void;
    delay?: number;
    retryDelay?: number;
  },
): DocumentSession<T> => {
  const listeners = new Set<() => void>();
  let { revision, content: base } = stored;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running: Promise<boolean> | null = null;
  let closed = false;
  let state: DocumentState<T> = {
    content: stored.content,
    status: 'saved',
    problem: null,
    gone: false,
    atRisk: false,
  };

  const set = (next: Partial<DocumentState<T>>): void => {
    state = { ...state, ...next };
    listeners.forEach((listener) => listener());
  };
  const isSaved = (): boolean => isSame(state.content, base);
  const later = (wait: number): void => {
    clearTimeout(timer);
    if (!closed) timer = setTimeout(() => void flush(), wait);
  };
  /** True when the browser holds whatever storage doesn't have yet. */
  const remember = (): boolean => {
    const others = unsaved.get().filter((entry) => entry.id !== id);
    if (isSaved()) {
      if (others.length < unsaved.get().length) unsaved.set(others);
      return true;
    }
    return unsaved.set(
      [{ id, content: state.content, base }, ...others].slice(0, unsavedLimit),
    );
  };
  const settle = (): void => {
    const atRisk = !remember();
    set({
      status: isSaved() ? 'saved' : 'unsaved',
      problem: null,
      gone: false,
      atRisk,
    });
  };

  const saveOnce = async (): Promise<boolean> => {
    if (isSaved()) {
      if (state.status !== 'saved') settle();
      return true;
    }
    if (!isOwner()) return false;
    const sent = state.content;
    set({ status: 'saving' });
    try {
      const saved = await save(id, revision, sent);
      if (!isOwner()) return false;
      revision = saved.revision;
      base = sent;
      settle();
      onSaved?.({ revision, content: sent });
      return true;
    } catch (error) {
      if (!isOwner()) return false;
      if (error instanceof NewerVersion) {
        const { newest } = error as NewerVersion<T>;
        const content = mergeChanges(base, state.content, newest.content);
        ({ revision, content: base } = newest);
        set({ content });
        settle();
        onSaved?.(newest);
        // Goes round again until nobody saved in between.
        return true;
      }
      const problem = error instanceof CloudError ? error.problem : 'other';
      set({
        status: 'failed',
        problem: cloudMessage(error),
        gone: problem === 'missing',
      });
      if (problem === 'offline') later(retryDelay);
      return false;
    }
  };

  const flush = async (): Promise<boolean> => {
    clearTimeout(timer);
    while (running) await running;
    running = saveOnce();
    const ok = await running;
    running = null;
    return ok && !isSaved() ? flush() : ok;
  };

  // What an earlier visit couldn't save.
  const waiting = unsaved.get().find((entry) => entry.id === id);
  if (waiting) {
    const content = mergeChanges(waiting.base, waiting.content, base);
    state = { ...state, content };
    if (!isSaved()) state = { ...state, status: 'unsaved' };
  }

  const onOnline = (): void => {
    if (state.status === 'failed') void flush();
  };

  const session: DocumentSession<T> = {
    getState: () => state,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    change: (apply) => {
      const content = apply(state.content);
      if (content === state.content) return;
      state = { ...state, content };
      if (!isOwner()) return set({});
      const atRisk = !remember();
      set({ status: isSaved() ? 'saved' : 'unsaved', atRisk });
      later(delay);
    },
    flush,
    refresh: (newest) => {
      if (running || newest.revision <= revision) return;
      const content = mergeChanges(base, state.content, newest.content);
      ({ revision, content: base } = newest);
      set({ content });
      remember();
    },
    open: () => {
      closed = false;
      globalThis.window?.addEventListener('online', onOnline);
      if (state.status === 'unsaved') later(delay);
    },
    close: () => {
      closed = true;
      clearTimeout(timer);
      globalThis.window?.removeEventListener('online', onOnline);
      if (!isSaved()) void flush();
    },
  };
  session.open();
  return session;
};
