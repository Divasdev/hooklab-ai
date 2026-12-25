import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';

import { getWorkspaceId } from '../lib/accountScope';
import { cloudKeys } from '../lib/queryClient';
import { cloudMessage } from '../services/cloud';
import {
  loadVoiceCopy,
  removeVoiceCopy,
  saveVoiceCopy,
  startVoiceCopy,
} from '../services/voiceService';
import {
  nextVoiceStep,
  voiceMarkStore,
  type VoiceCopy,
  type VoiceStep,
} from '../utils/voiceSync';
import { voiceStore } from '../utils/workspace';
import { useAccountId, useTeamId } from './useAccountData';
import { useLocalStore } from './useLocalStore';

/** A voice is a person's own, so with a team open nothing of it is read or kept. */
const useVoiceCopy = () => {
  const teamId = useTeamId();
  const account = useAccountId();
  const userId = teamId ? '' : account;
  const client = useQueryClient();
  const query = useQuery({
    queryKey: cloudKeys.voice(userId),
    queryFn: () => loadVoiceCopy(userId),
    enabled: Boolean(userId),
  });
  const local = useLocalStore(voiceStore);
  const mark = useLocalStore(voiceMarkStore);
  const copy = query.data ?? null;
  const step: VoiceStep | null = query.isSuccess
    ? nextVoiceStep(local, copy, mark)
    : null;

  /** Remembers what the account has now, unless someone else signed in. */
  const show = useCallback(
    (next: VoiceCopy | null): boolean => {
      if (getWorkspaceId() !== userId) return false;
      client.setQueryData(cloudKeys.voice(userId), next);
      return true;
    },
    [client, userId],
  );
  const take = useCallback(
    (next: VoiceCopy): void => {
      if (getWorkspaceId() !== userId) return;
      voiceMarkStore.set({ revision: next.revision, voice: next.voice });
      voiceStore.set(next.voice);
    },
    [userId],
  );
  /** Puts this browser's voice in the account, over that copy. */
  const push = useCallback(
    async (over: VoiceCopy): Promise<void> => {
      const voice = voiceStore.get();
      if (!voice || getWorkspaceId() !== userId) return;
      const saved = await saveVoiceCopy(userId, over.revision, voice);
      if (show(saved) && saved && saved.revision === over.revision + 1) {
        voiceMarkStore.set({ revision: saved.revision, voice: saved.voice });
      }
    },
    [userId, show],
  );
  return { userId, query, local, copy, step, show, take, push };
};

/**
 * Keeps this browser and the account the same, for people who asked for that.
 * Used once, for as long as someone is signed in.
 */
export function useVoiceSync(): void {
  const { copy, local, step, take, push } = useVoiceCopy();
  const tried = useRef('');

  useEffect(() => {
    if (step === 'forget') voiceMarkStore.set(null);
    if (!copy) return;
    if (step === 'take') take(copy);
    if (step === 'same' && voiceMarkStore.get()?.revision !== copy.revision) {
      voiceMarkStore.set({ revision: copy.revision, voice: copy.voice });
    }
    if (step === 'push') {
      // Once per voice. After a failure the panel offers to try again.
      const attempt = `${copy.revision} ${JSON.stringify(local)}`;
      if (tried.current === attempt) return;
      tried.current = attempt;
      push(copy).catch(() => undefined);
    }
  }, [step, copy, local, take, push]);
}

export interface VoiceSync {
  /** Null while it isn't known. */
  step: VoiceStep | null;
  copy: VoiceCopy | null;
  busy: boolean;
  problem: string | null;
  retry: () => void;
  start: () => void;
  /** Deletes the copy in the account. The voice here stays. */
  stop: () => void;
  keepMine: () => void;
  keepCopy: () => void;
  /** Deletes it in the account too, before it is removed here. */
  removeEverywhere: () => Promise<boolean>;
}

/** The switch, and what it says. Only for accounts; a guest gets "off". */
export function useVoiceSwitch(): VoiceSync {
  const { userId, query, copy, step, show, take, push } = useVoiceCopy();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const run = async (work: () => Promise<unknown>): Promise<boolean> => {
    if (busy) return false;
    setBusy(true);
    setProblem(null);
    try {
      await work();
      return true;
    } catch (error) {
      setProblem(cloudMessage(error));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const drop = async (): Promise<void> => {
    await removeVoiceCopy(userId);
    if (getWorkspaceId() !== userId) return;
    voiceMarkStore.set(null);
    show(null);
  };

  return {
    step: userId ? step : 'off',
    copy,
    busy,
    problem:
      problem ?? (userId && query.isError ? cloudMessage(query.error) : null),
    retry: () => {
      setProblem(null);
      if (step === 'push' && copy) void run(() => push(copy));
      else void query.refetch();
    },
    start: () =>
      void run(async () => {
        const voice = voiceStore.get();
        if (voice) show(await startVoiceCopy(userId, voice));
      }),
    stop: () => void run(drop),
    keepMine: () => {
      if (copy) void run(() => push(copy));
    },
    keepCopy: () => {
      if (copy) take(copy);
    },
    removeEverywhere: async () =>
      !userId || (query.isSuccess && !copy) ? true : run(drop),
  };
}
