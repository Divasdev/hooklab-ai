import type { Json } from '../types/database';
import type { ClientReview, ReviewDecision } from '../types/teams';
import { askCloud } from './cloud';

/**
 * What someone with a client link can do. They have no account: the token is all
 * they send, in the body of a request, and the database looks up what it opens.
 */

type Answer = 'saved' | 'changed' | 'closed' | 'too_many';

const statusOf = (value: Json): Answer =>
  (value as unknown as { status: Answer }).status;

/** Null when the link has ended, was turned off, or never existed. */
export const openReview = async (
  token: string,
): Promise<ClientReview | null> => {
  const { data } = await askCloud((cloud) =>
    cloud.rpc('open_review', { token }),
  );
  const answer = data as unknown as { status: string } & ClientReview;
  return answer.status === 'open' ? answer : null;
};

export const commentOnReview = async (
  token: string,
  comment: {
    author: string;
    body: string;
    scriptId?: string;
    sceneId?: string;
  },
): Promise<Answer> => {
  const { data } = await askCloud((cloud) =>
    cloud.rpc('comment_on_review', {
      token,
      author: comment.author,
      body: comment.body,
      ...(comment.scriptId ? { script: comment.scriptId } : {}),
      ...(comment.sceneId ? { scene: comment.sceneId } : {}),
    }),
  );
  return statusOf(data);
};

export const decideOnReview = async (
  token: string,
  decision: {
    author: string;
    scriptId: string;
    decision: ReviewDecision;
    message: string;
    seenText: string;
  },
): Promise<Answer> => {
  const { data } = await askCloud((cloud) =>
    cloud.rpc('decide_on_review', {
      token,
      author: decision.author,
      script: decision.scriptId,
      decision: decision.decision,
      message: decision.message,
      seen_text: decision.seenText,
    }),
  );
  return statusOf(data);
};
