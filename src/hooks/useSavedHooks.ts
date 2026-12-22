import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';

import { getAccountId } from '../lib/accountScope';
import { cloudKeys } from '../lib/queryClient';
import { cloudMessage } from '../services/cloud';
import {
  addSavedHooks,
  cloudHookLimit,
  labelSavedHook,
  listSavedHooks,
  removeSavedHook,
} from '../services/cloudHooksService';
import type { Platform } from '../types/hooks';
import {
  parseSavedHooks,
  savedHookLimit,
  savedHookMatches,
  savedHooksKey,
  type SavedHook,
} from '../utils/savedHooks';
import { trackEvent } from '../utils/analytics';
import { createId } from '../utils/localStore';
import { useAccountId } from './useAccountData';

// Create and the Library can be open together; both follow the same list.
const changedEvent = 'hooklab:saved-hooks';

interface SavedHooks {
  savedHooks: SavedHook[];
  /** True until an account's hooks have arrived. */
  loading: boolean;
  error: string | null;
  toggle: (text: string, framework: string, platform: Platform) => void;
  isSaved: (text: string, platform: Platform) => boolean;
  remove: (id: string) => void;
  setLabels: (id: string, labels: string) => void;
}

/** Hooks kept in this browser, for people without an account. */
function useBrowserHooks(): SavedHooks {
  const [savedHooks, setSavedHooks] = useState<SavedHook[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const refresh = () => {
      try {
        setSavedHooks(parseSavedHooks(localStorage.getItem(savedHooksKey)));
        setError(null);
      } catch {
        setError(
          'Your saved library could not be read. Browser storage may be unavailable.',
        );
      }
    };
    refresh();
    const onStorage = (event: StorageEvent) => {
      if (event.key === savedHooksKey || event.key === null) refresh();
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener(changedEvent, refresh);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(changedEvent, refresh);
    };
  }, []);

  const update = useCallback(
    (change: (current: SavedHook[]) => SavedHook[]) => {
      try {
        const next = change(
          parseSavedHooks(localStorage.getItem(savedHooksKey)),
        );
        localStorage.setItem(savedHooksKey, JSON.stringify(next));
        window.dispatchEvent(new Event(changedEvent));
      } catch (caught) {
        setError(
          caught instanceof Error && caught.message === 'Library full'
            ? `Your library has ${savedHookLimit} hooks. Export or remove a hook before saving another.`
            : 'Could not save this change. Check your browser storage and try again.',
        );
      }
    },
    [],
  );

  const toggle = (text: string, framework: string, platform: Platform) =>
    update((current) => {
      const existing = current.find((hook) =>
        savedHookMatches(hook, text, platform),
      );
      if (existing) return current.filter((hook) => hook.id !== existing.id);
      if (current.length >= savedHookLimit) throw new Error('Library full');
      trackEvent('hook_saved', { framework, platform });
      return [
        {
          id: createId(),
          text,
          framework,
          platform,
          labels: '',
          createdAt: Date.now(),
        },
        ...current,
      ];
    });

  return {
    savedHooks,
    loading: false,
    error,
    toggle,
    isSaved: (text: string, platform: Platform) =>
      savedHooks.some((hook) => savedHookMatches(hook, text, platform)),
    remove: (id: string) =>
      update((current) => current.filter((hook) => hook.id !== id)),
    setLabels: (id: string, labels: string) =>
      update((current) =>
        current.map((hook) =>
          hook.id === id ? { ...hook, labels: labels.slice(0, 120) } : hook,
        ),
      ),
  };
}

const unsavedId = 'saving-';
/** One waiting save per hook, so typing a label isn't a request per letter. */
const labelTimers = new Map<string, number>();

/** Hooks kept in the account. The list changes at once and follows the save. */
function useAccountHooks(userId: string): SavedHooks {
  const client = useQueryClient();
  const [failure, setFailure] = useState<string | null>(null);
  const key = cloudKeys.savedHooks(userId);
  const query = useQuery({
    queryKey: key,
    queryFn: listSavedHooks,
    enabled: Boolean(userId),
  });
  const savedHooks = query.data ?? [];

  const change = (
    next: (current: SavedHook[]) => SavedHook[],
    save: () => Promise<unknown>,
  ): void => {
    void client.cancelQueries({ queryKey: key });
    const before = client.getQueryData<SavedHook[]>(key);
    client.setQueryData<SavedHook[]>(key, (current) => next(current ?? []));
    setFailure(null);
    save()
      .then(() => client.invalidateQueries({ queryKey: key }))
      .catch((error: unknown) => {
        // The person may have signed out meanwhile; nothing to put back then.
        if (getAccountId() !== userId) return;
        client.setQueryData(key, before);
        setFailure(cloudMessage(error));
        void client.invalidateQueries({ queryKey: key });
      });
  };
  const remove = (id: string): void => {
    if (id.startsWith(unsavedId)) return;
    change(
      (current) => current.filter((hook) => hook.id !== id),
      () => removeSavedHook(id),
    );
  };

  return {
    savedHooks,
    loading: query.isPending,
    error: failure ?? (query.error ? cloudMessage(query.error) : null),
    toggle: (text, framework, platform) => {
      const existing = savedHooks.find((hook) =>
        savedHookMatches(hook, text, platform),
      );
      if (existing) {
        remove(existing.id);
        return;
      }
      if (savedHooks.length >= cloudHookLimit) {
        setFailure(
          `Your library has ${cloudHookLimit} hooks. Export or remove a hook before saving another.`,
        );
        return;
      }
      trackEvent('hook_saved', { framework, platform });
      const hook: SavedHook = {
        id: `${unsavedId}${createId()}`,
        text,
        framework,
        platform,
        labels: '',
        createdAt: Date.now(),
      };
      change(
        (current) => [hook, ...current],
        () => addSavedHooks([hook]),
      );
    },
    isSaved: (text, platform) =>
      savedHooks.some((hook) => savedHookMatches(hook, text, platform)),
    remove,
    setLabels: (id, value) => {
      if (id.startsWith(unsavedId)) return;
      const labels = value.slice(0, 120);
      void client.cancelQueries({ queryKey: key });
      client.setQueryData<SavedHook[]>(key, (current) =>
        current?.map((hook) => (hook.id === id ? { ...hook, labels } : hook)),
      );
      window.clearTimeout(labelTimers.get(id));
      labelTimers.set(
        id,
        window.setTimeout(() => {
          labelTimers.delete(id);
          if (getAccountId() !== userId) return;
          labelSavedHook(id, labels).catch((error: unknown) => {
            setFailure(cloudMessage(error));
            void client.invalidateQueries({ queryKey: key });
          });
        }, 600),
      );
    },
  };
}

/** The saved hooks of whoever is using the app: a guest or an account. */
export function useSavedHooks(): SavedHooks {
  const userId = useAccountId();
  const inBrowser = useBrowserHooks();
  const inAccount = useAccountHooks(userId);
  return userId ? inAccount : inBrowser;
}
