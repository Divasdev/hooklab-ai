import { getWorkspaceId } from '../lib/accountScope';
import type { CreatorContext, VoiceProfile } from '../types/creator';
import type { AskContext } from '../types/ask';
import type {
  AskResponse,
  ChatMessage,
  IdeaRequest,
  IdeaResponse,
  IdeasResponse,
  IdeaWishes,
  PlannedVideo,
  PlanRequest,
  PlanResponse,
  ReviewRequest,
  ReviewResponse,
  ReviewStep,
  StudioRequest,
  VideoIdea,
  VoiceResponse,
} from '../types/studio';
import { createId } from '../utils/localStore';
import {
  buildCreatorContext,
  parseIdea,
  type IdeaBatch,
  type KnownIdea,
} from '../utils/workspace';
import { HookLabApiError, isRecord, postMetered } from './api';

const path = '/api/studio';

/** A creator's own idea may be only a title, but the AI's never is. */
const isWholeIdea = (value: unknown): boolean => {
  const idea = parseIdea(value);
  return Boolean(idea?.angle && idea.hook);
};

const isIdeas = (value: unknown): value is IdeasResponse =>
  isRecord(value) &&
  Array.isArray(value.ideas) &&
  value.ideas.length > 0 &&
  value.ideas.every(isWholeIdea);

const isIdea = (value: unknown): value is IdeaResponse =>
  isRecord(value) && isWholeIdea(value.idea);

const isAnswer = (value: unknown): value is AskResponse =>
  isRecord(value) &&
  typeof value.reply === 'string' &&
  value.reply.length > 0 &&
  Array.isArray(value.suggestions);

const isPlan = (value: unknown): value is PlanResponse =>
  isRecord(value) &&
  typeof value.theme === 'string' &&
  Array.isArray(value.videos) &&
  value.videos.length > 0 &&
  value.videos.every(isWholeIdea);

const isVoice = (value: unknown): value is VoiceResponse =>
  isRecord(value) &&
  isRecord(value.voice) &&
  typeof value.voice.summary === 'string' &&
  Array.isArray(value.voice.traits);

const isReview = (value: unknown): value is ReviewResponse =>
  isRecord(value) &&
  Array.isArray(value.steps) &&
  value.steps.length > 0 &&
  value.steps.every(
    (step) =>
      isRecord(step) &&
      typeof step.text === 'string' &&
      Array.isArray(step.videos),
  );

const creator = (): CreatorContext => {
  const context = buildCreatorContext();
  if (!context) {
    throw new HookLabApiError('Tell HookLab what you make first.', 400);
  }
  return context;
};

const send = async <T>(
  request: StudioRequest,
  isValid: (value: unknown) => value is T,
): Promise<T> => {
  const owner = getWorkspaceId();
  const reply = await postMetered(path, request, isValid);
  // Pages keep replies in the storage of whoever is using the app. When that
  // changed while waiting, this one was never meant for them.
  if (getWorkspaceId() !== owner) {
    throw new HookLabApiError('This was for another account.', 409);
  }
  return reply;
};

/** Gives a new idea its id and what the creator said when asking for it. */
const known = (
  idea: VideoIdea,
  focus: string,
  { start = 'today', platform, language }: IdeaWishes,
): KnownIdea => ({
  ...idea,
  id: createId(),
  // A question isn't a fact, and neither is the subject of a series.
  ...(focus && (start === 'today' || start === 'idea') ? { facts: focus } : {}),
  ...(platform ? { platform } : {}),
  ...(language ? { language } : {}),
});

export const suggestIdeas = async (
  focus: string,
  wishes: IdeaWishes,
  avoid: string[],
): Promise<KnownIdea[]> => {
  const { ideas } = await send(
    {
      action: 'ideas',
      creator: creator(),
      avoid,
      ...wishes,
      ...(focus ? { focus } : {}),
    },
    isIdeas,
  );
  return ideas.map((idea) => known(idea, focus, wishes));
};

/** One new idea in place of `idea`: a different video, or another way in. */
export const replaceIdea = async (
  idea: VideoIdea,
  how: IdeaRequest['how'],
  { focus, wishes }: Pick<IdeaBatch, 'focus' | 'wishes'>,
  avoid: string[],
): Promise<KnownIdea> => {
  const { title, angle, series } = idea;
  const reply = await send(
    {
      action: 'idea',
      creator: creator(),
      replace: { title, angle },
      how,
      avoid,
      ...wishes,
      ...(focus ? { focus } : {}),
    },
    isIdea,
  );
  return {
    ...known(reply.idea, focus, wishes),
    ...(series ? { series } : {}),
  };
};

export const askPartner = async (
  messages: ChatMessage[],
  /** The work the creator picked. Nothing about it is sent without that. */
  context?: AskContext,
): Promise<AskResponse> =>
  send(
    {
      action: 'ask',
      creator: creator(),
      messages,
      ...(context ? { context } : {}),
    },
    isAnswer,
  );

/** New ideas for the places of a week the creator's own work leaves free. */
export const planWeek = async (
  request: Omit<PlanRequest, 'action' | 'creator'>,
): Promise<PlannedVideo[]> => {
  const { videos } = await send(
    { action: 'plan', creator: creator(), ...request },
    isPlan,
  );
  return videos.map((video) => ({ ...video, id: createId() }));
};

export const learnVoice = async (samples: string[]): Promise<VoiceProfile> =>
  (await send({ action: 'voice', creator: creator(), samples }, isVoice)).voice;

/** Next steps for a week. Works before the setup questions too. */
export const suggestSteps = async (
  request: Pick<ReviewRequest, 'findings' | 'videos'>,
): Promise<ReviewStep[]> => {
  const context = buildCreatorContext();
  const { steps } = await send(
    {
      action: 'review',
      // Only who the creator is and their language; the records say the rest.
      ...(context ? { creator: { profile: context.profile } } : {}),
      language: context?.profile.language ?? 'English',
      ...request,
    },
    isReview,
  );
  return steps;
};
