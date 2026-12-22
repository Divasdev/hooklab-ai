import type { CreatorContext, VoiceProfile } from '../types/creator';
import type {
  AskResponse,
  ChatMessage,
  IdeasResponse,
  PlanResponse,
  StudioRequest,
  VoiceResponse,
} from '../types/studio';
import { buildCreatorContext, parseIdea } from '../utils/workspace';
import { HookLabApiError, isRecord, postMetered } from './api';

const path = '/api/studio';

const isIdeas = (value: unknown): value is IdeasResponse =>
  isRecord(value) &&
  Array.isArray(value.ideas) &&
  value.ideas.length > 0 &&
  value.ideas.every((idea) => parseIdea(idea) !== null);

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
  value.videos.every((video) => parseIdea(video) !== null);

const isVoice = (value: unknown): value is VoiceResponse =>
  isRecord(value) &&
  isRecord(value.voice) &&
  typeof value.voice.summary === 'string' &&
  Array.isArray(value.voice.traits);

const creator = (): CreatorContext => {
  const context = buildCreatorContext();
  if (!context) {
    throw new HookLabApiError('Tell HookLab what you make first.', 400);
  }
  return context;
};

const send = <T>(
  request: StudioRequest,
  isValid: (value: unknown) => value is T,
): Promise<T> => postMetered(path, request, isValid);

export const suggestIdeas = async (
  focus: string,
  avoid: string[],
): Promise<IdeasResponse> =>
  send(
    {
      action: 'ideas',
      creator: creator(),
      avoid,
      ...(focus ? { focus } : {}),
    },
    isIdeas,
  );

export const askPartner = async (
  messages: ChatMessage[],
): Promise<AskResponse> =>
  send({ action: 'ask', creator: creator(), messages }, isAnswer);

export const planWeek = async (
  videos: number,
  theme: string,
  avoid: string[],
): Promise<PlanResponse> =>
  send(
    {
      action: 'plan',
      creator: creator(),
      videos,
      avoid,
      ...(theme ? { theme } : {}),
    },
    isPlan,
  );

export const learnVoice = async (samples: string[]): Promise<VoiceProfile> =>
  (await send({ action: 'voice', creator: creator(), samples }, isVoice)).voice;
