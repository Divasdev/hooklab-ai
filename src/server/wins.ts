import type { CreatorContext } from '../types/creator.js';
import { cleanLine } from './creatorContext.js';
import type { GeminiSchema } from './geminiSchemas.js';
import type { Body } from './studioTask.js';

/**
 * Lets an idea build on what did well for this creator and say so. The model
 * only names which record it used; the words shown to the creator come from
 * their own records, so it can't make up a success.
 */

const codeOf = (index: number): string => `W${index + 1}`;

/** The extra field an idea has when there is something to build on. */
export const winField = ({
  reasons = [],
}: CreatorContext): Record<string, GeminiSchema> =>
  reasons.length > 0
    ? {
        builds_on: {
          type: 'STRING',
          enum: [...reasons.map((_, index) => codeOf(index)), 'none'],
        },
      }
    : {};

/** `count` is how many videos are asked for. */
export const winRules = (
  { reasons = [] }: CreatorContext,
  count: number,
): string =>
  reasons.length === 0
    ? ''
    : `WHAT DID WELL FOR THIS CREATOR, from their own records:
${reasons.map((reason, index) => `${codeOf(index)}: ${reason}`).join('\n')}
- ${
        count > 1
          ? `Let two or three of the ${count} videos build on one of these: the same kind of opening, purpose, length or appeal, with a new subject.`
          : 'If it suits the video, build on one of these: the same kind of opening, purpose, length or appeal, with a new subject.'
      }
- "builds_on": the code of the one it really builds on, or "none". Never write the code or these figures anywhere else.
`;

/** The creator's own record behind an idea, when the reply names a real one. */
export const readWin = (
  value: Body,
  { reasons = [] }: CreatorContext,
): { because?: string } => {
  const code = cleanLine(value.builds_on, 4);
  const because = reasons.find((_, index) => codeOf(index) === code);
  return because ? { because } : {};
};
