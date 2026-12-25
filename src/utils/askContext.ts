import { askLimits, type AskContext, type AskProposal } from '../types/ask';
import type { PlanEntry } from '../types/calendar';
import type { Project } from '../types/projects';
import type { ResearchPlace, ResearchSource } from '../types/research';
import type { Scene, Script } from '../types/scripts';
import type { AskSubjectRef } from './chat';
import { addDays } from './dates';
import { placeEntries } from './planEntries';
import { pickSources } from './research';
import { partLabels } from './scripts';

/** One piece of the creator's work, ready to be talked about. */

export interface AskWork {
  subject: AskSubjectRef;
  project: Project | null;
  /** The project's chosen opening line. */
  finalHook: string;
  script: Script | null;
  sources: ResearchSource[];
  entries: PlanEntry[];
}

/** Where new notes go, and every place whose notes count. */
export const placesOf = (
  subject: AskSubjectRef,
  script: Pick<Script, 'id' | 'projectId'> | null,
): ResearchPlace[] => {
  if (subject.type === 'topic') return [{ type: 'topic', id: subject.id }];
  const projectId = subject.type === 'project' ? subject.id : script?.projectId;
  return [
    ...(projectId ? [{ type: 'project' as const, id: projectId }] : []),
    // Notes on one script of a project belong to that script.
    ...(script ? [{ type: 'script' as const, id: script.id }] : []),
  ];
};

const lookAhead = 21;

const isItsOwn = (
  entry: PlanEntry,
  { subject, script }: Pick<AskWork, 'subject' | 'script'>,
): boolean =>
  (subject.type === 'project' && entry.projectId === subject.id) ||
  (script !== null && entry.scriptId === script.id);

export const buildAskContext = (
  work: AskWork,
  { zone, today }: { zone: string; today: string },
): AskContext => {
  const { subject, project, finalHook, script, sources } = work;
  const placed = placeEntries(work.entries, zone).filter(
    ({ status }) => status !== 'posted',
  );
  const own = placed.filter((entry) => isItsOwn(entry, work));
  const until = addDays(today, lookAhead);
  const isTopic = subject.type === 'topic';
  return {
    about: subject.type,
    title: (project?.title ?? script?.title ?? subject.title).slice(
      0,
      askLimits.title,
    ),
    idea: (project?.originalIdea || script?.brief.idea || '').slice(
      0,
      askLimits.idea,
    ),
    notes: (project?.notes ?? '').slice(0, askLimits.notes),
    hook: (finalHook || script?.brief.hook || '').slice(0, askLimits.hook),
    script: script
      ? {
          id: script.id,
          title: script.title,
          platform: script.platform,
          language: script.language,
          seconds: script.seconds,
          facts: script.brief.facts.slice(0, askLimits.facts),
          scenes: script.scenes.map(
            ({ id, part, spoken, onScreen, visual }) => ({
              id,
              part,
              spoken,
              onScreen,
              visual,
            }),
          ),
        }
      : null,
    // A topic has nothing in the calendar to talk about.
    calendar: isTopic
      ? null
      : {
          today,
          entries: own.slice(0, askLimits.entries).map((entry) => ({
            id: entry.id,
            title: entry.title,
            ...entry.shown,
          })),
          busy: [
            ...new Set(
              placed.flatMap((entry) =>
                !own.includes(entry) &&
                entry.shown.day &&
                entry.shown.day >= today &&
                entry.shown.day <= until
                  ? [entry.shown.day]
                  : [],
              ),
            ),
          ].slice(0, askLimits.busy),
        },
    sources: pickSources(sources).sent,
  };
};

const count = (amount: number, one: string, many = `${one}s`): string =>
  `${amount} ${amount === 1 ? one : many}`;

/** What is sent, line by line, in words. It follows the request itself. */
export const describeContext = (
  context: AskContext,
  sources: ResearchSource[],
): string[] => {
  const { script, calendar } = context;
  const { sent, links, leftOut } = pickSources(sources);
  const parts = [
    context.about === 'topic' ? 'The name of the topic' : 'The title',
    ...(context.idea ? ['the idea'] : []),
    ...(context.notes ? ["the project's notes"] : []),
    ...(context.hook ? ['the opening line'] : []),
  ];
  return [
    `${parts.join(', ')}.`,
    ...(script
      ? [
          `The script “${script.title}”: ${count(script.scenes.length, 'scene')}${script.facts ? ' and the real details you gave for it' : ''}.`,
        ]
      : []),
    ...(sent.length > 0
      ? [
          `${count(sent.length, 'note or source', 'notes and sources')}, with their full text.`,
        ]
      : ['No notes or sources: there are none with text yet.']),
    ...(links > 0
      ? [`Not sent: ${count(links, 'link')} nobody has read yet.`]
      : []),
    ...(leftOut > 0
      ? [
          `Not sent: ${count(leftOut, 'older source')}. One question has room for the newest.`,
        ]
      : []),
    ...(calendar
      ? [
          `${calendar.entries.length > 0 ? `${count(calendar.entries.length, 'planned video')} of this work with ${calendar.entries.length === 1 ? 'its' : 'their'} day, and the` : 'The'} days in the next three weeks that already have another video, without titles.`,
        ]
      : []),
    'What you said here about it before.',
  ];
};

/**
 * Whether a suggestion is about something that was in the question. An id that
 * wasn't sent is dropped, whoever made it up.
 */
export const isAbout = (
  proposal: AskProposal,
  context: AskContext,
): boolean => {
  if (proposal.kind === 'scene') {
    return (
      context.script?.id === proposal.scriptId &&
      context.script.scenes.some(({ id }) => id === proposal.sceneId)
    );
  }
  if (proposal.kind === 'move') {
    return (
      context.calendar?.entries.some(({ id }) => id === proposal.entryId) ??
      false
    );
  }
  if (proposal.kind === 'plan') return context.calendar !== null;
  return true;
};

export const sceneName = (scenes: Scene[], id: string): string => {
  const index = scenes.findIndex((scene) => scene.id === id);
  return index < 0
    ? 'a scene'
    : `scene ${index + 1} (${partLabels[scenes[index].part].toLowerCase()})`;
};
