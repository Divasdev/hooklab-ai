import { QueryClient } from '@tanstack/react-query';

import { CloudError } from '../services/cloud';
import { onAccountChange } from './accountScope';

const canPass = (error: Error): boolean =>
  !(error instanceof CloudError) || error.problem === 'offline';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: (failures, error) => failures < 2 && canPass(error),
      retryDelay: (attempt) => Math.min(4000, 700 * 2 ** attempt),
    },
  },
});

// Nothing one account loaded may still be in memory for the next one.
onAccountChange(() => queryClient.clear());

/** Every key starts with the account, so two accounts can never share one. */
export const cloudKeys = {
  profile: (userId: string) => ['account', userId, 'profile'] as const,
  avatar: (userId: string, path: string) =>
    ['account', userId, 'avatar', path] as const,
  creator: (userId: string) => ['account', userId, 'creator'] as const,
  preferences: (userId: string) => ['account', userId, 'preferences'] as const,
  projects: (userId: string) => ['account', userId, 'projects'] as const,
  project: (userId: string, projectId: string) =>
    ['account', userId, 'projects', projectId] as const,
  finalHooks: (userId: string) =>
    ['account', userId, 'projects', 'final-hooks'] as const,
  projectHooks: (userId: string, projectId: string) =>
    ['account', userId, 'projects', projectId, 'hooks'] as const,
  savedHooks: (userId: string) => ['account', userId, 'saved-hooks'] as const,
  history: (userId: string) => ['account', userId, 'history'] as const,
};
