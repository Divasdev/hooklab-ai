import { CloudError } from '../services/cloud';
import { toStoredPosts, type PostStorage } from '../services/postService';
import type { PostSource, PublishSet } from '../types/publishing';
import { NewerVersion } from './documentSession';
import { createId, createLocalStore } from './localStore';
import { parsePublishSet, publishContentOf } from './publishing';

/** A guest's post texts, in this browser only. */
export const guestPostLimit = 60;

export const guestPostsStore = createLocalStore(
  'hooklab_posts',
  (value): PublishSet[] => {
    const seen = new Set<string>();
    return (Array.isArray(value) ? value : [])
      .flatMap((item) => parsePublishSet(item) ?? [])
      .filter(({ id }) => !seen.has(id) && seen.add(id))
      .slice(0, guestPostLimit);
  },
);

const later = <T>(work: () => T): Promise<T> =>
  new Promise((resolve) => resolve(work()));

const find = ({ kind, id }: PostSource): PublishSet | undefined =>
  guestPostsStore
    .get()
    .find((set) => (kind === 'script' ? set.scriptId : set.id) === id);

const keep = (set: PublishSet): PublishSet => {
  const before = guestPostsStore.get();
  const others = before.filter(({ id }) => id !== set.id);
  if (others.length >= guestPostLimit) {
    throw new CloudError(
      'full',
      `This browser keeps the post texts of ${guestPostLimit} videos. Delete an old transcript or script first.`,
    );
  }
  if (guestPostsStore.set([set, ...others])) return set;
  guestPostsStore.set(before);
  throw new CloudError(
    'full',
    "This browser's storage is full, so the post texts aren't saved. Download them, or delete an old script.",
  );
};

export const guestPosts: PostStorage = {
  listTranscripts: () =>
    later(() =>
      guestPostsStore
        .get()
        .filter(({ scriptId }) => scriptId === null)
        .map(({ id, title, language, updatedAt }) => ({
          id,
          title,
          language,
          updatedAt,
        }))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    ),

  load: (source) =>
    later(() => {
      const set = find(source);
      if (!set && source.kind === 'transcript') throw new CloudError('missing');
      return set ?? null;
    }),

  save: (source, revision, content) =>
    later(() => {
      const current = find(source);
      if (!current && (revision > 0 || source.kind === 'transcript')) {
        throw new CloudError('missing');
      }
      if (current && current.revision !== revision) {
        throw new NewerVersion(toStoredPosts(current));
      }
      const now = new Date().toISOString();
      return keep({
        id: current?.id ?? createId(),
        scriptId: source.kind === 'script' ? source.id : null,
        createdAt: current?.createdAt ?? now,
        ...publishContentOf(content),
        revision: revision + 1,
        updatedAt: now,
      });
    }),

  start: (id, content) =>
    later(() => {
      const known = find({ kind: 'transcript', id });
      if (known) return known;
      const now = new Date().toISOString();
      return keep({
        ...publishContentOf(content),
        id,
        scriptId: null,
        revision: 1,
        createdAt: now,
        updatedAt: now,
      });
    }),

  remove: (id) =>
    later(() => {
      guestPostsStore.set((sets) => sets.filter((set) => set.id !== id));
    }),
};

/** Together with their script. */
export const removeGuestPosts = (scriptId: string): void => {
  if (find({ kind: 'script', id: scriptId })) {
    guestPostsStore.set((sets) =>
      sets.filter((set) => set.scriptId !== scriptId),
    );
  }
};
