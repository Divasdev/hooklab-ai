import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';

import { getWorkspaceId } from '../lib/accountScope';
import { cloudKeys } from '../lib/queryClient';
import { cloudMessage } from '../services/cloud';
import {
  addIdeas,
  changeIdea,
  cloudIdeaLimit,
  listIdeas,
  removeIdea,
} from '../services/ideaService';
import type { VideoIdea } from '../types/studio';
import { showToast } from '../utils/toast';
import {
  savedIdeaLimit,
  savedIdeasStore,
  type KnownIdea,
  type SavedIdea,
} from '../utils/workspace';
import { useTeamId, useWorkspaceId } from './useAccountData';
import { useListChange } from './useListChange';
import { useLocalStore } from './useLocalStore';

type ProjectChoice = Pick<SavedIdea, 'projectId'>;

export interface SavedIdeas {
  ideas: SavedIdea[];
  /** True until an account's ideas have arrived. */
  loading: boolean;
  error: string | null;
  retry: () => void;
  find: (idea: VideoIdea) => SavedIdea | undefined;
  /** Saves a new idea, or this newer text of a saved one. False if refused. */
  save: (idea: KnownIdea, project?: ProjectChoice) => Promise<boolean>;
  /** Takes an idea off the list, with a way back. */
  remove: (idea: SavedIdea) => void;
}

const findIn =
  (ideas: SavedIdea[]) =>
  (idea: VideoIdea): SavedIdea | undefined =>
    ideas.find(({ id }) => id === idea.id) ??
    ideas.find(({ title }) => title === idea.title);

const toSaved = (
  idea: KnownIdea,
  before: SavedIdea | undefined,
  project?: ProjectChoice,
): SavedIdea => ({
  ...idea,
  id: before?.id ?? idea.id,
  createdAt: before?.createdAt ?? Date.now(),
  projectId: project ? project.projectId : before?.projectId,
});

const put = (ideas: SavedIdea[], idea: SavedIdea): SavedIdea[] =>
  ideas.some(({ id }) => id === idea.id)
    ? ideas.map((item) => (item.id === idea.id ? idea : item))
    : [idea, ...ideas].sort((a, b) => b.createdAt - a.createdAt);

const without =
  ({ id }: SavedIdea) =>
  (ideas: SavedIdea[]): SavedIdea[] =>
    ideas.filter((idea) => idea.id !== id);

const refused = (message: string): false => {
  showToast(message, { tone: 'problem' });
  return false;
};

const noRetry = (): void => undefined;

/** The saved ideas of whoever is using the app: a guest or an account. */
export function useSavedIdeas(): SavedIdeas {
  const userId = useWorkspaceId();
  const teamId = useTeamId();
  const client = useQueryClient();
  const changeList = useListChange<SavedIdea>(cloudKeys.savedIdeas);
  const inBrowser = useLocalStore(savedIdeasStore);
  const query = useQuery({
    queryKey: cloudKeys.savedIdeas(userId),
    queryFn: () => listIdeas(teamId),
    enabled: Boolean(userId),
  });

  /** What is stored now, not what this page rendered. */
  const latest = useCallback(
    (): SavedIdea[] =>
      userId
        ? (client.getQueryData<SavedIdea[]>(cloudKeys.savedIdeas(userId)) ?? [])
        : savedIdeasStore.get(),
    [userId, client],
  );

  /** True once the change is stored. Otherwise it is taken back and said. */
  const change = useCallback(
    async (
      next: (ideas: SavedIdea[]) => SavedIdea[],
      back: (ideas: SavedIdea[]) => SavedIdea[],
      store: () => Promise<unknown>,
    ): Promise<boolean> => {
      if (!userId) {
        return (
          savedIdeasStore.set(next) ||
          refused(
            "This browser's storage is full, so the change is gone when you close the page.",
          )
        );
      }
      try {
        await changeList(next, back, store);
        return true;
      } catch (error) {
        // The person may have signed out meanwhile; nothing to say then.
        return getWorkspaceId() === userId && refused(cloudMessage(error));
      }
    },
    [userId, changeList],
  );

  const save = useCallback(
    async (idea: KnownIdea, project?: ProjectChoice): Promise<boolean> => {
      const ideas = latest();
      // By id only: another idea with the same title is another idea.
      const before = ideas.find(({ id }) => id === idea.id);
      const limit = userId ? cloudIdeaLimit : savedIdeaLimit;
      if (!before && ideas.length >= limit) {
        return refused(
          `You have ${limit} saved ideas. Remove one before saving another.`,
        );
      }
      const saved = toSaved(idea, before, project);
      return change(
        (current) => put(current, saved),
        before ? (current) => put(current, before) : without(saved),
        async () => {
          // Nothing is known about a list that hasn't arrived, so add first.
          const added = await addIdeas([saved], teamId);
          if (added === 0) await changeIdea(saved, teamId);
        },
      );
    },
    [latest, change, userId, teamId],
  );

  const remove = useCallback(
    (idea: SavedIdea): void => {
      const again = (ideas: SavedIdea[]): SavedIdea[] => put(ideas, idea);
      void change(without(idea), again, () => removeIdea(idea.id, teamId)).then(
        (done) => {
          if (!done) return;
          showToast('Idea removed.', {
            action: {
              label: 'Undo',
              run: () =>
                void change(again, without(idea), () =>
                  addIdeas([idea], teamId),
                ),
            },
          });
        },
      );
    },
    [change, teamId],
  );

  const { data, error, isPending, refetch } = query;
  return useMemo(() => {
    const ideas = userId ? (data ?? []) : inBrowser;
    return {
      ideas,
      loading: Boolean(userId) && isPending,
      error: userId && error && !data ? cloudMessage(error) : null,
      retry: userId ? () => void refetch() : noRetry,
      find: findIn(ideas),
      save,
      remove,
    };
  }, [userId, data, inBrowser, isPending, error, refetch, save, remove]);
}
