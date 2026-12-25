import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react';

import { getWorkspaceId } from '../lib/accountScope';
import { cloudKeys } from '../lib/queryClient';
import { scriptsOf, type ScriptStorage } from '../services/scriptService';
import type { NewScript, Script } from '../types/scripts';
import { guestScripts, guestScriptsStore } from '../utils/guestScripts';
import {
  openScriptSession,
  type ScriptSession,
  type SessionState,
} from '../utils/scriptSession';
import { useTeamId, useWorkspaceId } from './useAccountData';

/** Offline, a guest's scripts still work and an account hears what is wrong. */
const always = { networkMode: 'always' } as const;

export const useScriptStorage = (): ScriptStorage => {
  const teamId = useTeamId();
  return useWorkspaceId() ? scriptsOf(teamId) : guestScripts;
};

export const useScripts = () => {
  const userId = useWorkspaceId();
  const storage = useScriptStorage();
  const client = useQueryClient();
  // Another tab of the same browser may be the one that changed them.
  useEffect(
    () =>
      userId
        ? undefined
        : guestScriptsStore.subscribe(
            () =>
              void client.invalidateQueries({
                queryKey: cloudKeys.scripts(''),
                exact: true,
              }),
          ),
    [userId, client],
  );
  return useQuery({
    queryKey: cloudKeys.scripts(userId),
    queryFn: storage.list,
    ...always,
  });
};

export const useScript = (id: string) => {
  const userId = useWorkspaceId();
  const storage = useScriptStorage();
  const client = useQueryClient();
  return useQuery({
    queryKey: cloudKeys.script(userId, id),
    queryFn: () => storage.load(id),
    // Coming from the list, the editor opens at once and then checks.
    initialData: () =>
      client
        .getQueryData<Script[]>(cloudKeys.scripts(userId))
        ?.find((script) => script.id === id),
    initialDataUpdatedAt: 0,
    ...always,
  });
};

export const useScriptVersions = (id: string, enabled: boolean) => {
  const userId = useWorkspaceId();
  const storage = useScriptStorage();
  return useQuery({
    queryKey: cloudKeys.scriptVersions(userId, id),
    queryFn: () => storage.listVersions(id),
    enabled,
    ...always,
  });
};

/** Puts a stored script in every list that shows it. */
export const useShowScript = () => {
  const userId = useWorkspaceId();
  const client = useQueryClient();
  return useCallback(
    (script: Script): void => {
      client.setQueryData(cloudKeys.script(userId, script.id), script);
      client.setQueryData<Script[]>(cloudKeys.scripts(userId), (scripts) =>
        scripts
          ? [script, ...scripts.filter(({ id }) => id !== script.id)]
          : scripts,
      );
    },
    [userId, client],
  );
};

export const useScriptActions = () => {
  const userId = useWorkspaceId();
  const storage = useScriptStorage();
  const client = useQueryClient();
  const show = useShowScript();
  const refresh = () => {
    void client.invalidateQueries({
      queryKey: cloudKeys.scripts(userId),
      exact: true,
    });
    // A script counts as work on its project.
    if (userId) {
      void client.invalidateQueries({ queryKey: cloudKeys.projects(userId) });
    }
  };
  const onSuccess = (script: Script): void => {
    show(script);
    refresh();
  };

  return {
    create: useMutation({
      mutationFn: (script: NewScript) => storage.create(script),
      onSuccess,
      ...always,
    }),
    setProject: useMutation({
      mutationFn: ({
        id,
        projectId,
      }: {
        id: string;
        projectId: string | null;
      }) => storage.setProject(id, projectId),
      onSuccess,
      ...always,
    }),
    remove: useMutation({
      mutationFn: (id: string) => storage.remove(id),
      onSuccess: (_, id) => {
        client.setQueryData<Script[]>(cloudKeys.scripts(userId), (scripts) =>
          scripts?.filter((script) => script.id !== id),
        );
        client.removeQueries({ queryKey: cloudKeys.script(userId, id) });
        refresh();
        // Its planned video stays, without the link.
        void client.invalidateQueries({ queryKey: cloudKeys.calendar(userId) });
      },
      ...always,
    }),
  };
};

/** The open script. It is saved while it is written; see utils/scriptSession. */
export const useScriptSession = (
  stored: Script,
): { session: ScriptSession; state: SessionState } => {
  const storage = useScriptStorage();
  const userId = useWorkspaceId();
  const client = useQueryClient();
  const show = useShowScript();
  const [session] = useState(() =>
    openScriptSession(stored, storage, {
      isOwner: () => getWorkspaceId() === userId,
      onSaved: show,
      onVersion: () =>
        void client.invalidateQueries({
          queryKey: cloudKeys.scriptVersions(userId, stored.id),
        }),
    }),
  );
  const state = useSyncExternalStore(session.subscribe, session.getState);

  useEffect(() => session.refresh(stored), [session, stored]);
  useEffect(() => {
    session.open();
    // Closing a phone app gives no other warning than this.
    const onHide = (): void => void session.flush();
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      session.close();
    };
  }, [session]);

  // Everything else is kept in this browser, so nothing else needs a warning.
  const { atRisk } = state;
  useEffect(() => {
    if (!atRisk) return;
    const warn = (event: BeforeUnloadEvent): void => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [atRisk]);

  return useMemo(() => ({ session, state }), [session, state]);
};
