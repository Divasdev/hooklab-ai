import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';

import { getAccountId } from '../lib/accountScope';
import { cloudKeys } from '../lib/queryClient';
import {
  countGuestWork,
  findGuestWork,
  importGuestWork,
  type GuestWork,
  type ImportProgress,
  type ImportResult,
} from '../utils/guestImport';
import { useAccountId, usePreferences } from './useAccountData';

interface GuestImport {
  work: GuestWork;
  /** How many things are waiting to be copied. */
  waiting: number;
  progress: ImportProgress | null;
  result: ImportResult | null;
  run: () => void;
}

/** What a guest left in this browser, and copying it into this account. */
export const useGuestImport = (): GuestImport => {
  const userId = useAccountId();
  const client = useQueryClient();
  const preferences = usePreferences().data;
  const saveHistory = preferences?.saveHistory ?? true;
  const saveResults = preferences?.saveResults === true;
  const [work, setWork] = useState(findGuestWork);
  const [progress, setProgress] = useState<ImportProgress | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);

  const run = useCallback(() => {
    const isStillWanted = (): boolean => getAccountId() === userId;
    setResult(null);
    setProgress({ done: 0, total: countGuestWork(work) });
    void importGuestWork(work, {
      saveHistory,
      saveResults,
      isStillWanted,
      onProgress: setProgress,
    }).then((finished) => {
      if (!isStillWanted()) return;
      setProgress(null);
      setResult(finished);
      setWork(findGuestWork());
      for (const key of [
        cloudKeys.scripts(userId),
        cloudKeys.transcripts(userId),
        cloudKeys.calendar(userId),
        cloudKeys.results(userId),
        cloudKeys.savedIdeas(userId),
        cloudKeys.savedHooks(userId),
        cloudKeys.research(userId),
        cloudKeys.history(userId),
      ]) {
        void client.invalidateQueries({ queryKey: key });
      }
    });
  }, [client, saveHistory, saveResults, userId, work]);

  return { work, waiting: countGuestWork(work), progress, result, run };
};
