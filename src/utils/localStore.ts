import { onAccountChange, scopedKey } from '../lib/accountScope';

/**
 * Data that lives in this browser. Every page reads the same copy, so a change
 * on one screen shows on the others, and other tabs follow along. A guest and
 * each signed-in account have their own copy; see lib/accountScope.
 */
export interface LocalStore<T> {
  /** The guest's key. Accounts use scopedKey(key). */
  readonly key: string;
  get: () => T;
  /** False when the browser refused to save; the value still works until reload. */
  set: (next: T | ((current: T) => T)) => boolean;
  subscribe: (listener: () => void) => () => void;
  /** What a page rendered at build time shows: never someone's stored data. */
  getServer: () => T;
  /** Whether a raw stored value (from a backup) is one this store accepts. */
  accepts: (raw: unknown) => boolean;
  /** Turns anything found in storage into a usable value. */
  parse: (raw: unknown) => T;
}

export const createLocalStore = <T>(
  key: string,
  /** Returns a usable value for anything found in storage, or for null. */
  parse: (value: unknown) => T,
): LocalStore<T> => {
  const empty = parse(null);
  const listeners = new Set<() => void>();
  let value: T = empty;
  /** The stored text `value` came from; unchanged text means nothing to do. */
  let raw: string | null = null;
  /** The browser refused the last save, so memory is ahead of storage. */
  let unsaved = false;

  /**
   * Storage events only reach a store that a page is showing, so another tab
   * may have saved since the last look. Without this, the next save here would
   * put the old copy back.
   */
  const refresh = (): void => {
    if (unsaved) return;
    try {
      const stored = window.localStorage.getItem(scopedKey(key));
      if (stored === raw) return;
      raw = stored;
      value = stored === null ? empty : parse(JSON.parse(stored) as unknown);
    } catch {
      value = empty;
    }
  };
  let loaded = false;
  const get = (): T => {
    if (!loaded) refresh();
    loaded = true;
    return value;
  };
  const notify = (): void => listeners.forEach((listener) => listener());
  // Someone signed in or out: forget the old copy and read the new owner's.
  onAccountChange(() => {
    value = empty;
    raw = null;
    unsaved = false;
    refresh();
    notify();
  });
  const onStorage = (event: StorageEvent): void => {
    if (event.key !== scopedKey(key) && event.key !== null) return;
    unsaved = false;
    refresh();
    notify();
  };

  return {
    key,
    get,
    getServer: () => empty,
    parse,
    accepts: (raw) => {
      try {
        return (
          raw !== null && JSON.stringify(parse(raw)) !== JSON.stringify(empty)
        );
      } catch {
        return false;
      }
    },
    set: (next) => {
      refresh();
      loaded = true;
      value =
        typeof next === 'function' ? (next as (current: T) => T)(value) : next;
      try {
        const text = value === null ? null : JSON.stringify(value);
        if (text === null) window.localStorage.removeItem(scopedKey(key));
        else window.localStorage.setItem(scopedKey(key), text);
        raw = text;
        unsaved = false;
      } catch {
        unsaved = true;
      }
      notify();
      return !unsaved;
    },
    subscribe: (listener) => {
      if (listeners.size === 0) {
        window.addEventListener('storage', onStorage);
        refresh();
      }
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) {
          window.removeEventListener('storage', onStorage);
        }
      };
    },
  };
};

export const createId = (): string =>
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
