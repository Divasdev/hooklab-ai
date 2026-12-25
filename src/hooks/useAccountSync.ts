import { useEffect, useState } from 'react';

import {
  defaultsStore,
  dnaStore,
  studioDefaults,
  toCreatorProfile,
  toDnaContext,
} from '../utils/creatorDna';
import type { LocalStore } from '../utils/localStore';
import { getTheme, setTheme } from '../utils/theme';
import { profileStore } from '../utils/workspace';
import { useAccount } from './useAccount';
import { useDna, usePreferences, useSavePreferences } from './useAccountData';
import { useResults } from './useResults';
import { useVoiceSync } from './useVoiceSync';

const put = <T>(store: LocalStore<T>, next: T): void => {
  // An equal copy would look like a change, and Create would drop its settings.
  if (JSON.stringify(store.get()) !== JSON.stringify(next)) store.set(next);
};

/**
 * Hands the account's Creator DNA and preferences to the pages that were built
 * for a browser-only profile. Returns whether those pages can be shown: they
 * read their starting values once, so they wait for the first answer. If it
 * fails, they start from the last known copy.
 */
export function useAccountSync(): boolean {
  const dna = useDna();
  const preferences = usePreferences();
  const { mutate: savePreferences } = useSavePreferences();
  const [ready, setReady] = useState(false);
  const answered = !dna.isPending && !preferences.isPending;
  useVoiceSync();
  // Only Pro sends what did well, from whichever page is opened first.
  useResults(useAccount().status?.plan === 'pro');

  useEffect(() => {
    if (dna.data && preferences.data) {
      put(profileStore, toCreatorProfile(dna.data, preferences.data));
      put(dnaStore, toDnaContext(dna.data));
      put(defaultsStore, studioDefaults(dna.data, preferences.data));
    }
    // Only now: a page shown any earlier would start from the old copy.
    if (answered) setReady(true);
  }, [dna.data, preferences.data, answered]);

  const theme = preferences.data?.theme;
  const touched = preferences.data?.touched;
  useEffect(() => {
    if (!theme || theme === getTheme()) return;
    // A new account keeps the look this browser already has.
    if (touched) setTheme(theme);
    else savePreferences({ theme: getTheme() });
  }, [theme, touched, savePreferences]);

  return ready;
}
