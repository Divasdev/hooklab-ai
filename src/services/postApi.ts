import type { HookLanguage, Platform } from '../types/hooks';
import {
  postLimits,
  type PieceDraft,
  type PostDraft,
  type PostPiece,
} from '../types/publishing';
import type {
  PostRequest,
  PostRequestSource,
  PostResponse,
  PostsRequest,
  PostsResponse,
} from '../types/studio';
import { buildCreatorContext } from '../utils/workspace';
import { isRecord, postMetered } from './api';

const path = '/api/studio';

/** What a page writes post texts from. */
export interface PostMaterial {
  from: 'script' | 'transcript';
  language: HookLanguage;
  words: string;
  facts: string;
  cta: string;
}

const isTexts = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');
const isSlides = (value: unknown): boolean =>
  Array.isArray(value) &&
  value.every(
    (slide) =>
      isRecord(slide) &&
      typeof slide.heading === 'string' &&
      typeof slide.text === 'string',
  );

const hasPieces: Record<
  PostPiece,
  (value: Record<string, unknown>) => boolean
> = {
  titles: ({ titles }) => isTexts(titles) && titles.length > 0,
  caption: ({ caption, tags }) => typeof caption === 'string' && isTexts(tags),
  script: ({ script }) => typeof script === 'string',
  slides: ({ slides }) => isSlides(slides),
};

/** Works without a profile too, like a script. */
const sourceOf = (material: PostMaterial): PostRequestSource => ({
  creator: buildCreatorContext(),
  ...material,
});

export const writePosts = async (
  material: PostMaterial,
  platforms: Platform[],
): Promise<PostDraft[]> => {
  const request: PostsRequest = {
    action: 'posts',
    ...sourceOf(material),
    platforms,
  };
  const { posts } = await postMetered(
    path,
    request,
    (value): value is PostsResponse =>
      isRecord(value) &&
      Array.isArray(value.posts) &&
      value.posts.length === platforms.length &&
      value.posts.every(
        (post) =>
          isRecord(post) &&
          platforms.some((platform) => platform === post.platform) &&
          Object.values(hasPieces).every((has) => has(post)),
      ),
  );
  return posts;
};

export const writePiece = async (
  material: PostMaterial,
  platform: Platform,
  piece: PostPiece,
  { now = '', instruction = '' }: { now?: string; instruction?: string } = {},
): Promise<PieceDraft> => {
  const request: PostRequest = {
    action: 'post',
    ...sourceOf(material),
    platform,
    piece,
    ...(now ? { now: now.slice(0, postLimits.caption) } : {}),
    ...(instruction ? { instruction } : {}),
  };
  const { post } = await postMetered(
    path,
    request,
    (value): value is PostResponse =>
      isRecord(value) && isRecord(value.post) && hasPieces[piece](value.post),
  );
  return post;
};
