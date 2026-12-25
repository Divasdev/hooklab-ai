import { QueryClient } from '@tanstack/react-query';

import { CloudError } from '../services/cloud';
import type { PostSource } from '../types/publishing';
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
  // A guest's scripts and ideas are in this browser, under an owner of "".
  scripts: (userId: string) => ['account', userId, 'scripts'] as const,
  script: (userId: string, id: string) =>
    ['account', userId, 'scripts', id] as const,
  scriptVersions: (userId: string, id: string) =>
    ['account', userId, 'scripts', id, 'versions'] as const,
  production: (userId: string, id: string) =>
    ['account', userId, 'scripts', id, 'filming'] as const,
  facts: (userId: string, id: string) =>
    ['account', userId, 'scripts', id, 'facts'] as const,
  // Under the script's own key, so they are forgotten together.
  posts: (userId: string, { kind, id }: PostSource) =>
    kind === 'script'
      ? (['account', userId, 'scripts', id, 'posts'] as const)
      : (['account', userId, 'transcripts', id] as const),
  transcripts: (userId: string) => ['account', userId, 'transcripts'] as const,
  savedIdeas: (userId: string) => ['account', userId, 'saved-ideas'] as const,
  calendar: (userId: string) => ['account', userId, 'calendar'] as const,
  // The start of every list of research, and one list by what it is about.
  research: (userId: string) => ['account', userId, 'research'] as const,
  researchOf: (userId: string, place: string) =>
    ['account', userId, 'research', place] as const,
  voice: (userId: string) => ['account', userId, 'voice'] as const,
  results: (userId: string) => ['account', userId, 'results'] as const,
  billing: (userId: string) => ['account', userId, 'billing'] as const,
  history: (userId: string) => ['account', userId, 'history'] as const,
  teams: (userId: string) => ['account', userId, 'teams'] as const,
  // Of the open team. A workspace is "account/team", see lib/accountScope.
  creators: (workspace: string) => ['account', workspace, 'creators'] as const,
  people: (workspace: string) => ['account', workspace, 'people'] as const,
  invitations: (workspace: string) =>
    ['account', workspace, 'invitations'] as const,
  links: (workspace: string, target = '') =>
    ['account', workspace, 'links', target] as const,
  assignments: (workspace: string, projectId = '') =>
    ['account', workspace, 'assignments', projectId] as const,
  comments: (workspace: string, target: string) =>
    ['account', workspace, 'comments', target] as const,
  reviews: (workspace: string, scriptId: string) =>
    ['account', workspace, 'reviews', scriptId] as const,
  activity: (workspace: string, projectId = '') =>
    ['account', workspace, 'activity', projectId] as const,
  deals: (userId: string) => ['account', userId, 'deals'] as const,
  dealContacts: (userId: string) =>
    ['account', userId, 'deal-contacts'] as const,
  deliverables: (userId: string) =>
    ['account', userId, 'deliverables'] as const,
  dealFees: (userId: string) => ['account', userId, 'deal-fees'] as const,
  payments: (userId: string) => ['account', userId, 'payments'] as const,
  mediaKit: (userId: string, creatorId: string) =>
    ['account', userId, 'media-kit', creatorId] as const,
};
