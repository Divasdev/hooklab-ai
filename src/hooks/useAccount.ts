import { useEffect, useSyncExternalStore } from 'react';

import {
  getAccountState,
  refreshAccount,
  subscribeAccount,
  type AccountState,
} from '../utils/account';

/** Plan, usage and Pro key. Loads the status once when first used. */
export function useAccount(): AccountState {
  const state = useSyncExternalStore(subscribeAccount, getAccountState);

  useEffect(() => {
    if (!getAccountState().status) void refreshAccount();
  }, []);

  return state;
}
