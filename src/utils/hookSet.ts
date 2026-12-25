import type {
  HookResult,
  HookScores,
  RewriteHookResponse,
} from '../types/hooks';
import { createLocalStore } from './localStore';
import { hasNumber } from './numbers';
import { estimateSpeakSeconds } from './speakTime';

/** What can be done with a set of written hooks, without a screen. */

/** A line for the first seconds; more than this is a script. */
export const maxHookLength = 400;

export const hookOrders = [
  'best',
  'time',
  'overall',
  'curiosity',
  'clarity',
  'scroll_stop',
  'platform_fit',
] as const;
export type HookOrder = (typeof hookOrders)[number];

export const hookOrderLabels: Record<HookOrder, string> = {
  best: 'Best pick first',
  time: 'Shortest to say',
  overall: 'Highest overall score',
  curiosity: 'Curiosity',
  clarity: 'Clarity',
  scroll_stop: 'Scroll stop',
  platform_fit: 'Platform fit',
};

export const overallScore = (scores: HookScores): number =>
  (scores.curiosity +
    scores.clarity +
    scores.scroll_stop +
    scores.platform_fit) /
  4;

/** Scores of an older wording don't count, so those hooks come last. */
const rank = (hook: HookResult, order: HookOrder): number => {
  if (order === 'best') return hook.best_pick ? 0 : 1;
  if (order === 'time') return estimateSpeakSeconds(hook.text);
  if (hook.outdated) return 1000;
  return -(order === 'overall'
    ? overallScore(hook.scores)
    : hook.scores[order]);
};

export const sortHooks = (hooks: HookResult[], order: HookOrder) =>
  [...hooks].sort((a, b) => rank(a, order) - rank(b, order));

const withNumbers = (hook: HookResult, numbers?: string[]): HookResult => {
  const open = (numbers ?? hook.check_numbers ?? []).filter((number) =>
    hasNumber(hook.text, number),
  );
  const next = { ...hook };
  if (open.length > 0) next.check_numbers = open;
  else delete next.check_numbers;
  return next;
};

/**
 * The creator's own words. What the AI said was about the older ones, so it is
 * marked until they ask for it again. Figures they typed are theirs.
 */
export const editHook = (hook: HookResult, text: string): HookResult =>
  withNumbers({ ...hook, text: text.trim(), outdated: true });

/** New wording, or the same wording judged again. */
export const applyRewrite = (
  hook: HookResult,
  {
    text,
    why,
    scores,
    on_screen_text,
    visual,
    check_numbers,
  }: RewriteHookResponse,
): HookResult => {
  const next: HookResult = {
    ...hook,
    text,
    why,
    scores,
    // Drop the old overlay rather than pair it with new wording.
    on_screen_text,
    visual,
    check_numbers,
  };
  delete next.outdated;
  return next;
};

/** A new set, except for the hooks the creator locked. One is the best pick. */
export const keepLocked = (
  before: HookResult[],
  after: HookResult[],
  locked: ReadonlySet<string>,
): HookResult[] => {
  const kept = before.filter(({ framework }) => locked.has(framework));
  if (kept.length === 0) return after;
  const merged = after.map(
    (hook) =>
      kept.find(({ framework }) => framework === hook.framework) ?? hook,
  );
  const known = new Set(merged.map(({ framework }) => framework));
  merged.push(...kept.filter(({ framework }) => !known.has(framework)));
  const best =
    merged.find((hook) => hook.best_pick && !locked.has(hook.framework)) ??
    sortHooks(merged, 'overall')[0];
  return merged.map((hook) => ({ ...hook, best_pick: hook === best }));
};

/** Two at most: a third takes the place of the one chosen first. */
export const toggleShortlist = (
  shortlist: readonly string[],
  framework: string,
): string[] =>
  shortlist.includes(framework)
    ? shortlist.filter((item) => item !== framework)
    : [...shortlist, framework].slice(-2);

export const compactStore = createLocalStore(
  'hooklab_hooks_compact',
  (value): boolean => value === true,
);
