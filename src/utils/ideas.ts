import type { Platform, HookLanguage } from '../types/hooks';
import { projectLimits, type ProjectFields } from '../types/projects';
import { scriptLimits } from '../types/scripts';
import type { VideoIdea } from '../types/studio';
import { blankNumbers, hasNumber } from './numbers';
import type { ScriptSeed } from './scripts';
import {
  dismissedLimit,
  dismissedStore,
  ideasStore,
  type KnownIdea,
  type SavedIdea,
} from './workspace';

/** What can be done with ideas, wherever they are kept. */

// --- The set on screen --------------------------------------------------------

const changeSet = (change: (ideas: KnownIdea[]) => KnownIdea[]): void => {
  ideasStore.set((batch) =>
    batch ? { ...batch, ideas: change(batch.ideas) } : batch,
  );
};

/** Takes an idea off the set for good. Returns the way back. */
export const dismissIdea = (idea: KnownIdea): (() => void) => {
  const index =
    ideasStore.get()?.ideas.findIndex(({ id }) => id === idea.id) ?? -1;
  dismissedStore.set((ideas) =>
    [idea, ...ideas.filter(({ title }) => title !== idea.title)].slice(
      0,
      dismissedLimit,
    ),
  );
  changeSet((ideas) => ideas.filter(({ id }) => id !== idea.id));
  return () => {
    forgetDismissed(idea);
    if (index < 0) return;
    changeSet((ideas) =>
      ideas.some(({ id }) => id === idea.id)
        ? ideas
        : [...ideas.slice(0, index), idea, ...ideas.slice(index)],
    );
  };
};

export const forgetDismissed = (idea: KnownIdea): void => {
  dismissedStore.set((ideas) => ideas.filter(({ id }) => id !== idea.id));
};

/** Puts one idea in place of another. False when that one is gone. */
export const swapIdea = (id: string, next: KnownIdea): boolean => {
  if (!ideasStore.get()?.ideas.some((idea) => idea.id === id)) return false;
  changeSet((ideas) => ideas.map((idea) => (idea.id === id ? next : idea)));
  return true;
};

// --- Changing one -------------------------------------------------------------

export type IdeaFields = Omit<VideoIdea, 'id' | 'check_numbers'>;

/** The creator's own words. Figures they left as they were stay marked. */
export const editIdea = <T extends KnownIdea>(
  idea: T,
  fields: IdeaFields,
): T => {
  const next = { ...idea, ...fields };
  const open = (idea.check_numbers ?? []).filter((number) =>
    [next.title, next.angle, next.hook].some((text) => hasNumber(text, number)),
  );
  if (open.length > 0) next.check_numbers = open;
  else delete next.check_numbers;
  return next;
};

// --- Taking one along ---------------------------------------------------------

const written = (idea: VideoIdea) => {
  const plain = (text: string): string =>
    blankNumbers(text.trim(), idea.check_numbers ?? []);
  return {
    title: plain(idea.title),
    angle: plain(idea.angle),
    hook: plain(idea.hook),
  };
};

/**
 * The text an idea starts with on the Create page. A figure the AI made up is
 * left blank, or everything written from this text would take it for a fact.
 */
export const ideaToScript = (idea: VideoIdea): string => {
  const { title, angle, hook } = written(idea);
  return [
    title,
    angle,
    idea.facts?.trim() ? `Real details: ${idea.facts.trim()}` : '',
    hook ? `First line idea: ${hook}` : '',
  ]
    .filter(Boolean)
    .join('\n');
};

/** What only the creator can add before this is true. */
export const missingDetail = (idea: VideoIdea): string =>
  [
    idea.fill_in?.trim(),
    idea.check_numbers?.length
      ? 'Put your real number where it says ___, or take it out.'
      : '',
  ]
    .filter(Boolean)
    .join(' ');

const shotList = ({ shots }: VideoIdea): string =>
  shots.length > 0
    ? `Shots to film:\n${shots.map((shot) => `- ${shot}`).join('\n')}`
    : '';

export const projectFromIdea = (
  idea: VideoIdea,
  platform: Platform,
): ProjectFields => ({
  title: written(idea).title.slice(0, projectLimits.title),
  description: idea.series ? `Part of the series: ${idea.series}` : '',
  platform: idea.platform ?? platform,
  contentType: 'talking_head',
  originalIdea: ideaToScript(idea).slice(0, projectLimits.idea),
  notes: [missingDetail(idea), shotList(idea)]
    .filter(Boolean)
    .join('\n\n')
    .slice(0, projectLimits.notes),
});

export const scriptFromIdea = (
  idea: VideoIdea,
  {
    platform,
    language,
    project,
  }: {
    platform: Platform;
    language: HookLanguage;
    project?: ScriptSeed['project'];
  },
): ScriptSeed => {
  const { shots } = idea;
  // Scripts mark unconfirmed figures themselves, except in a line to be said.
  const hook = idea.check_numbers?.some((number) =>
    hasNumber(idea.hook, number),
  )
    ? ''
    : idea.hook;
  return {
    title: idea.title,
    idea: [idea.title, idea.angle, shotList(idea)].filter(Boolean).join('\n'),
    hook,
    facts: idea.facts,
    goal: idea.goal,
    fillIn: idea.fill_in,
    checkNumbers: idea.check_numbers,
    platform: idea.platform ?? platform,
    language: idea.language ?? language,
    project,
    ...(shots.length > 1
      ? {
          scenes: shots.map((shot, index) => ({
            part:
              index === 0
                ? ('opening' as const)
                : index === shots.length - 1
                  ? ('payoff' as const)
                  : ('body' as const),
            spoken: index === 0 ? hook : '',
            visual: shot.slice(0, scriptLimits.visual),
          })),
        }
      : {}),
  };
};

// --- Finding one again --------------------------------------------------------

export interface IdeaFilter {
  query: string;
  effort: VideoIdea['effort'] | '';
  goal: NonNullable<VideoIdea['goal']> | '';
  series: string;
}

export const noFilter: IdeaFilter = {
  query: '',
  effort: '',
  goal: '',
  series: '',
};

export const filterIdeas = <T extends SavedIdea>(
  ideas: T[],
  { query, effort, goal, series }: IdeaFilter,
): T[] => {
  const words = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  return ideas.filter((idea) => {
    const text = [
      idea.title,
      idea.angle,
      idea.hook,
      idea.facts,
      idea.series,
      idea.format,
    ]
      .join(' ')
      .toLocaleLowerCase();
    return (
      words.every((word) => text.includes(word)) &&
      (!effort || idea.effort === effort) &&
      (!goal || idea.goal === goal) &&
      (!series || idea.series === series)
    );
  });
};
