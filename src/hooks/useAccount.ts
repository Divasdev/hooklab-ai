import { useEffect, useSyncExternalStore } from 'react';

import {
  getAccountState,
  getServerAccountState,
  refreshAccount,
  subscribeAccount,
  type AccountState,
} from '../utils/account';

/** Keep long-lived tabs in sync with the next UTC day and other tabs. */
export function useAccount(): AccountState {
  const state = useSyncExternalStore(
    subscribeAccount,
    getAccountState,
    getServerAccountState,
  );

  useEffect(() => {
    if (!getAccountState().status) void refreshAccount();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void refreshAccount();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  const resetAt = state.status?.resetAt;
  useEffect(() => {
    if (!resetAt) return;
    const timer = window.setTimeout(
      () => void refreshAccount(),
      Math.max(1000, resetAt - Date.now() + 1000),
    );
    return () => window.clearTimeout(timer);
  }, [resetAt]);

  return state;
}
