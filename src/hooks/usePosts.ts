import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect } from 'react';

import { cloudKeys } from '../lib/queryClient';
import {
  postsOf,
  toStoredPosts,
  type PostStorage,
} from '../services/postService';
import type {
  PostSource,
  PublishContent,
  PublishSet,
} from '../types/publishing';
import type { Stored, Unsaved } from '../utils/documentSession';
import { guestPosts, guestPostsStore } from '../utils/guestPosts';
import { createLocalStore } from '../utils/localStore';
import { postDraftsStore } from '../utils/postDrafts';
import {
  parsePublishContent,
  readSourceKey,
  sourceKey,
} from '../utils/publishing';
import { isRecord } from '../utils/scripts';
import { useTeamId, useWorkspaceId } from './useAccountData';
import { useDocumentSession } from './useDocumentSession';

/** Post texts that haven't reached storage yet. */
export const unsavedPostsStore = createLocalStore(
  'hooklab_unsaved_posts',
  (value): Unsaved<PublishContent>[] =>
    (Array.isArray(value) ? value : []).flatMap((item) =>
      isRecord(item) && typeof item.id === 'string'
        ? [
            {
              id: item.id,
              content: parsePublishContent(item.content),
              base: parsePublishContent(item.base),
            },
          ]
        : [],
    ),
);

/** Offline, a guest's texts still work and an account hears what is wrong. */
const always = { networkMode: 'always' } as const;

const useStorage = (): PostStorage => {
  const teamId = useTeamId();
  return useWorkspaceId() ? postsOf(teamId) : guestPosts;
};

/** The texts of a script or a transcript. Null: a script has none yet. */
export const usePosts = (source: PostSource, enabled = true) => {
  const userId = useWorkspaceId();
  const storage = useStorage();
  return useQuery({
    queryKey: cloudKeys.posts(userId, source),
    queryFn: () => storage.load(source),
    enabled,
    ...always,
  });
};

export const usePostSession = (
  source: PostSource,
  stored: Stored<PublishContent>,
) => {
  const userId = useWorkspaceId();
  const storage = useStorage();
  const client = useQueryClient();
  const { kind, id } = source;
  const save = useCallback(
    async (key: string, revision: number, content: PublishContent) => {
      const saved = await storage.save(readSourceKey(key), revision, content);
      client.setQueryData<PublishSet | null>(
        cloudKeys.posts(userId, { kind, id }),
        saved,
      );
      if (kind === 'transcript') {
        void client.invalidateQueries({
          queryKey: cloudKeys.transcripts(userId),
          exact: true,
        });
      }
      return toStoredPosts(saved);
    },
    [storage, client, userId, kind, id],
  );
  return useDocumentSession(sourceKey(source), stored, {
    save,
    unsaved: unsavedPostsStore,
  });
};

export const useTranscripts = () => {
  const userId = useWorkspaceId();
  const storage = useStorage();
  const client = useQueryClient();
  // Another tab of the same browser may be the one that changed them.
  useEffect(
    () =>
      userId
        ? undefined
        : guestPostsStore.subscribe(
            () =>
              void client.invalidateQueries({
                queryKey: cloudKeys.transcripts(''),
                exact: true,
              }),
          ),
    [userId, client],
  );
  return useQuery({
    queryKey: cloudKeys.transcripts(userId),
    queryFn: storage.listTranscripts,
    ...always,
  });
};

/** Changes and replies that waited for something that is deleted now. */
export const forgetPosts = (source: PostSource): void => {
  const key = sourceKey(source);
  unsavedPostsStore.set((items) => items.filter(({ id }) => id !== key));
  postDraftsStore.set((drafts) => drafts.filter((item) => item.source !== key));
};

export const useTranscriptActions = () => {
  const userId = useWorkspaceId();
  const storage = useStorage();
  const client = useQueryClient();
  const refresh = (): void =>
    void client.invalidateQueries({
      queryKey: cloudKeys.transcripts(userId),
      exact: true,
    });
  return {
    start: useMutation({
      mutationFn: ({ id, content }: { id: string; content: PublishContent }) =>
        storage.start(id, content),
      onSuccess: (set) => {
        client.setQueryData<PublishSet | null>(
          cloudKeys.posts(userId, { kind: 'transcript', id: set.id }),
          set,
        );
        refresh();
      },
      ...always,
    }),
    remove: useMutation({
      mutationFn: (id: string) => storage.remove(id),
      onSuccess: (_, id) => {
        const source: PostSource = { kind: 'transcript', id };
        forgetPosts(source);
        client.removeQueries({ queryKey: cloudKeys.posts(userId, source) });
        refresh();
      },
      ...always,
    }),
  };
};
