import { askSubjects, type AskProposal, type AskSubject } from '../types/ask';
import { ownSource, researchLimits, type FactCheck } from '../types/research';
import { sceneParts, scriptLimits, type SceneDraft } from '../types/scripts';
import { studioLimits, type ChatMessage } from '../types/studio';
import { isDay } from './dates';
import { createId, createLocalStore } from './localStore';
import { cleanLink } from './research';
import { parseScene } from './scripts';
import { isTime, isZone } from './timeZone';
import { parseIdea } from './workspace';
import type { Scene } from '../types/scripts';
import type { PlanEntry } from '../types/calendar';

/** The chat in Ask. It stays in this browser, for accounts too. */

/** What the creator is talking about: one of their things, by its id. */
export interface AskSubjectRef {
  type: AskSubject;
  /** For a topic, its name. */
  id: string;
  title: string;
}

type Fields = Record<string, unknown>;
const isRecord = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const cut = (value: unknown, max: number): string =>
  typeof value === 'string' ? value.slice(0, max) : '';
const texts = (value: unknown, count: number, max: number): string[] =>
  (Array.isArray(value) ? value : [])
    .map((item) => cut(item, max))
    .filter(Boolean)
    .slice(0, count);

const parseSubject = (value: unknown): AskSubjectRef | null => {
  if (!isRecord(value)) return null;
  const type = askSubjects.find((name) => name === value.type);
  const id = cut(value.id, researchLimits.topic);
  const title = cut(value.title, 120);
  return type && id && title ? { type, id, title } : null;
};

/** What Ask may see. Null until the creator picks something. */
export const askSubjectStore = createLocalStore(
  'hooklab_ask_about',
  parseSubject,
);

export const subjectKey = (
  subject: Pick<AskSubjectRef, 'type' | 'id'> | null | undefined,
): string => (subject ? `${subject.type}:${subject.id}` : '');

/** A checked statement, with the name of its source as it was then. */
export interface CitedFact extends FactCheck {
  from?: string;
  url?: string;
}

/** What is needed to take an accepted change back. */
export type ProposalUndo =
  | { kind: 'idea'; ideaId: string }
  | { kind: 'scene'; before: Scene }
  | { kind: 'plan'; entryId: string }
  | { kind: 'move'; before: Pick<PlanEntry, 'day' | 'time' | 'zone'> };

export type StoredProposal = AskProposal & {
  state: 'open' | 'done' | 'dismissed';
  undo?: ProposalUndo;
  /** The scene as it was sent, to notice what was changed since. */
  asked?: Scene;
};

export interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  suggestions?: string[];
  video_idea?: string;
  /** What was open when this was said. Left out for nothing in particular. */
  about?: AskSubjectRef;
  facts?: CitedFact[];
  proposal?: StoredProposal;
}

const parseDraft = (value: unknown): SceneDraft | null => {
  if (!isRecord(value)) return null;
  const spoken = cut(value.spoken, scriptLimits.spoken);
  const onScreen = cut(value.on_screen_text, scriptLimits.onScreen);
  const visual = cut(value.visual, scriptLimits.visual);
  if (!spoken && !onScreen && !visual) return null;
  const fillIn = cut(value.fill_in, 200);
  const numbers = texts(value.check_numbers, 5, 40);
  return {
    part: sceneParts.find((part) => part === value.part) ?? 'body',
    spoken,
    on_screen_text: onScreen,
    visual,
    ...(fillIn ? { fill_in: fillIn } : {}),
    ...(numbers.length > 0 ? { check_numbers: numbers } : {}),
  };
};

/** A suggestion as the server sent it, or as it was stored. */
export const parseProposal = (value: unknown): AskProposal | null => {
  if (!isRecord(value)) return null;
  const why = cut(value.why, 240);
  if (value.kind === 'idea') {
    const idea = parseIdea(value.idea);
    return idea ? { kind: 'idea', why, idea } : null;
  }
  if (value.kind === 'scene') {
    const draft = parseDraft(value.draft);
    const scriptId = cut(value.scriptId, 80);
    const sceneId = cut(value.sceneId, 80);
    return draft && scriptId && sceneId
      ? { kind: 'scene', why, scriptId, sceneId, draft }
      : null;
  }
  if (!isDay(value.day)) return null;
  const when = { day: value.day, time: isTime(value.time) ? value.time : null };
  if (value.kind === 'plan') {
    const title = cut(value.title, 120).trim();
    return title ? { kind: 'plan', why, title, ...when } : null;
  }
  const entryId = cut(value.entryId, 80);
  return value.kind === 'move' && entryId
    ? { kind: 'move', why, entryId, ...when }
    : null;
};

const parseUndo = (
  value: unknown,
  kind: AskProposal['kind'],
): ProposalUndo | null => {
  if (!isRecord(value) || value.kind !== kind) return null;
  if (kind === 'idea') {
    const ideaId = cut(value.ideaId, 80);
    return ideaId ? { kind, ideaId } : null;
  }
  if (kind === 'plan') {
    const entryId = cut(value.entryId, 80);
    return entryId ? { kind, entryId } : null;
  }
  if (!isRecord(value.before)) return null;
  if (kind === 'scene') {
    const before = parseScene(value.before);
    return before ? { kind, before } : null;
  }
  const { day, time, zone } = value.before;
  const isTimed = isDay(day) && isTime(time) && isZone(zone);
  return {
    kind,
    before: {
      day: isDay(day) ? day : null,
      time: isTimed ? time : null,
      zone: isTimed ? zone : null,
    },
  };
};

const parseStored = (value: unknown): StoredProposal | null => {
  const proposal = parseProposal(value);
  if (!proposal || !isRecord(value)) return null;
  const undo = parseUndo(value.undo, proposal.kind);
  const asked = proposal.kind === 'scene' ? parseScene(value.asked) : null;
  return {
    ...proposal,
    state:
      (['done', 'dismissed'] as const).find((name) => name === value.state) ??
      'open',
    ...(undo ? { undo } : {}),
    ...(asked ? { asked } : {}),
  };
};

export const parseFacts = (value: unknown): CitedFact[] =>
  (Array.isArray(value) ? value : [])
    .flatMap((item): CitedFact[] => {
      if (!isRecord(item)) return [];
      const text = cut(item.text, researchLimits.statement);
      if (!text) return [];
      const source = cut(item.source, 80) || null;
      const quote = cut(item.quote, researchLimits.quote);
      // Without the words, there is nothing that backs it.
      if (!source || !quote) return [{ text, source: null }];
      const from = cut(item.from, researchLimits.title);
      const url = cleanLink(item.url);
      return [
        {
          text,
          source,
          quote,
          ...(item.differs === true ? { differs: true as const } : {}),
          ...(item.isRead === true && source !== ownSource
            ? { isRead: true as const }
            : {}),
          ...(from ? { from } : {}),
          ...(url ? { url } : {}),
        },
      ];
    })
    .slice(0, researchLimits.facts);

export const chatTurnLimit = 40;

export const parseTurn = (value: unknown): ChatTurn | null => {
  if (!isRecord(value)) return null;
  const role = (['user', 'assistant'] as const).find(
    (name) => name === value.role,
  );
  const text = cut(value.text, studioLimits.answer);
  if (!role || !text) return null;
  const about = parseSubject(value.about);
  const turn: ChatTurn = {
    id: cut(value.id, 80) || createId(),
    role,
    text,
    ...(about ? { about } : {}),
  };
  if (role === 'user') return turn;
  const idea = cut(value.video_idea, 500);
  const facts = parseFacts(value.facts);
  const proposal = parseStored(value.proposal);
  return {
    ...turn,
    suggestions: texts(value.suggestions, 3, 80),
    ...(idea ? { video_idea: idea } : {}),
    ...(facts.length > 0 ? { facts } : {}),
    ...(proposal ? { proposal } : {}),
  };
};

export const chatStore = createLocalStore('hooklab_chat', (value): ChatTurn[] =>
  (Array.isArray(value) ? value : [])
    .flatMap((item) => parseTurn(item) ?? [])
    .slice(0, chatTurnLimit),
);

export const addTurn = (turn: Omit<ChatTurn, 'id'>): void => {
  chatStore.set((turns) =>
    [...turns, { ...turn, id: createId() }].slice(-chatTurnLimit),
  );
};

export const changeProposal = (
  turnId: string,
  change: Pick<StoredProposal, 'state' | 'undo'>,
): void => {
  chatStore.set((turns) =>
    turns.map((turn) =>
      turn.id === turnId && turn.proposal
        ? { ...turn, proposal: { ...turn.proposal, ...change } }
        : turn,
    ),
  );
};

/**
 * The turns that are sent along, oldest first: only what was said about the same
 * thing. What was said about other work stays here.
 */
export const messagesAbout = (
  turns: ChatTurn[],
  subject: AskSubjectRef | null,
): ChatMessage[] =>
  turns
    .filter(({ about }) => subjectKey(about) === subjectKey(subject))
    .slice(-studioLimits.chatTurns)
    .map(({ role, text }) => ({ role, text }));
