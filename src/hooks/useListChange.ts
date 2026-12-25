import {
  hashKey,
  useQueryClient,
  type QueryClient,
  type QueryKey,
} from '@tanstack/react-query';
import { useCallback } from 'react';

import { getWorkspaceId } from '../lib/accountScope';
import { CloudError } from '../services/cloud';
import { useWorkspaceId } from './useAccountData';

export type ChangeList<T> = (
  /** The list with the change in it. */
  next: (items: T[]) => T[],
  /** The list with only this change taken back. */
  back: (items: T[]) => T[],
  store: () => Promise<unknown>,
) => Promise<void>;

/** Changes on their way, by list. A list is only read again after the last. */
const running = new Map<string, number>();

/**
 * Shows a change to an account's list at once, then makes it true or takes it
 * back and throws. Changes made meanwhile stay.
 */
export const listChanger =
  <T>(client: QueryClient, key: QueryKey, userId: string): ChangeList<T> =>
  async (next, back, store) => {
    const name = hashKey(key);
    const isMine = (): boolean => getWorkspaceId() === userId;
    // "Undo" or "Try again" in a message that outlived the sign-in it is from.
    if (!isMine()) throw new CloudError('session');
    running.set(name, (running.get(name) ?? 0) + 1);
    try {
      await client.cancelQueries({ queryKey: key });
      client.setQueryData<T[]>(key, (items) => items && next(items));
      await store();
    } catch (error) {
      // Without a connection no newer list will arrive to put this right.
      if (isMine()) {
        client.setQueryData<T[]>(key, (items) => items && back(items));
      }
      throw error;
    } finally {
      const left = (running.get(name) ?? 1) - 1;
      if (left > 0) running.set(name, left);
      else {
        running.delete(name);
        if (isMine()) void client.invalidateQueries({ queryKey: key });
      }
    }
  };

export const useListChange = <T>(
  keyFor: (userId: string) => QueryKey,
): ChangeList<T> => {
  const userId = useWorkspaceId();
  const client = useQueryClient();
  return useCallback(
    (next, back, store) =>
      listChanger<T>(client, keyFor(userId), userId)(next, back, store),
    [client, keyFor, userId],
  );
};
