import { z } from 'zod';

import { contentGoals, type CreatorDna } from '../types/account';
import {
  audienceLevels,
  creatorTypes,
  maxNicheLength,
  personalityTraits,
} from '../types/creator';
import { hookWindows, languages, platforms, tones } from '../types/hooks';
import { contentTypes } from '../types/projects';
import { errorsOf, type FormErrors } from './projectForm';

/** The most each answer may hold. The database checks the same numbers. */
export const dnaMax = {
  creator_name: 80,
  bio: 300,
  niche: maxNicheLength,
  sub_niches: 8,
  target_audience: 200,
  audience_interests: 8,
  audience_problems: 400,
  content_pillars: 6,
  writing_style: 400,
  common_phrases: 8,
  words_to_avoid: 15,
  word: 60,
  avoid: 40,
  hooks: 5,
  hook: 280,
  scripts: 3,
  script: 2000,
} as const;

const line = (max: number, name: string) =>
  z.string().trim().max(max, `Shorten ${name}.`);
const words = (max: number, length: number, name: string) =>
  z
    .array(line(length, name))
    .max(max, `Use at most ${max} for ${name}.`)
    .transform((items) => items.filter(Boolean));

const dnaSchema = z
  .object({
    creator_name: line(dnaMax.creator_name, 'your name'),
    bio: line(dnaMax.bio, 'the bio'),
    creator_type: z.enum(creatorTypes).nullable(),
    niche: line(dnaMax.niche, 'the topic'),
    sub_niches: words(dnaMax.sub_niches, dnaMax.word, 'other topics'),
    target_audience: line(dnaMax.target_audience, 'the audience'),
    audience_level: z.enum(audienceLevels).nullable(),
    audience_interests: words(
      dnaMax.audience_interests,
      dnaMax.word,
      'interests',
    ),
    audience_problems: line(dnaMax.audience_problems, 'the problems'),
    preferred_platforms: z.array(z.enum(platforms)),
    preferred_languages: z.array(z.enum(languages)),
    preferred_hook_duration: z.literal(hookWindows).nullable(),
    content_pillars: words(dnaMax.content_pillars, dnaMax.word, 'themes'),
    content_format: z.enum(contentTypes).nullable(),
    preferred_tone: z.enum(tones).nullable(),
    personality: z.array(z.enum(personalityTraits)),
    writing_style: line(dnaMax.writing_style, 'the writing style'),
    content_goals: z.array(z.enum(contentGoals)),
    common_phrases: words(dnaMax.common_phrases, dnaMax.word, 'phrases'),
    words_to_avoid: words(
      dnaMax.words_to_avoid,
      dnaMax.avoid,
      'words to avoid',
    ),
    example_content: z.object({
      hooks: words(dnaMax.hooks, dnaMax.hook, 'each example hook'),
      scripts: words(dnaMax.scripts, dnaMax.script, 'each example script'),
    }),
  })
  .refine((dna) => dna.creator_type !== 'other' || dna.niche !== '', {
    path: ['niche'],
    message: 'Write what your videos are about.',
  });

export const checkDna = (
  dna: CreatorDna,
):
  | { ok: true; dna: CreatorDna }
  | { ok: false; errors: FormErrors<CreatorDna> } => {
  const checked = dnaSchema.safeParse(dna);
  return checked.success
    ? { ok: true, dna: checked.data }
    : { ok: false, errors: errorsOf(checked.error) };
};
