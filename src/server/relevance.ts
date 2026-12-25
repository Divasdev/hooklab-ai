import type {
  GenerateHooksRequest,
  GenerateHooksResponse,
} from '../types/hooks.js';

export { findUnsupportedNumbers } from '../utils/numbers.js';

const stopWords = new Set(
  (
    'about after again also because before being between could every first ' +
    'from have hear here into just like made make many more most much once ' +
    'only over same some than that their them then there these they this ' +
    'those what when where which while with without would your'
  ).split(' '),
);

const latinWordPattern = /[a-z0-9][a-z0-9'-]{2,}/gi;

const normalize = (value: string): string => value.toLowerCase();

export const extractTopicAnchors = (script: string): string[] => {
  if (!script || typeof script !== 'string') {
    return [];
  }

  const matches = normalize(script).match(latinWordPattern) ?? [];
  const frequencies = new Map<string, number>();

  for (const match of matches) {
    const word = match.replace(/^'+|'+$/g, '');

    if (word.length < 4 || stopWords.has(word)) {
      continue;
    }

    frequencies.set(word, (frequencies.get(word) ?? 0) + 1);
  }

  return [...frequencies.entries()]
    .sort((first, second) => {
      const frequencyDelta = second[1] - first[1];

      if (frequencyDelta !== 0) {
        return frequencyDelta;
      }

      return second[0].length - first[0].length;
    })
    .slice(0, 12)
    .map(([word]) => word);
};

export const isGenerationGrounded = (
  request: GenerateHooksRequest,
  response: GenerateHooksResponse,
): boolean => {
  // Anchors are Latin words, so a Devanagari reply can't be compared to them.
  if (request.language === 'Hindi' || response.mode === 'compare') {
    return true;
  }

  const anchors = extractTopicAnchors(request.script);

  if (anchors.length < 3) {
    return true;
  }

  // Judged over the whole batch: a pattern interrupt may name the topic late.
  const batch = normalize(
    response.hooks.map((hook) => `${hook.text} ${hook.why}`).join(' '),
  );
  const used = anchors.filter((anchor) => batch.includes(anchor)).length;

  if (used < 3) {
    console.warn(`[HookLab] Grounding failed: ${used} of 3 topic words used.`);
    return false;
  }

  return true;
};
