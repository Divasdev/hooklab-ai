import type { KitItem, Shot } from '../types/production.js';

type Camera = Pick<Shot, 'size' | 'angle' | 'move'>;

/** Shots one person can't film with just a phone in their hand. */
const needs: Array<{
  isNeeded: (shot: Camera) => boolean;
  oneOf: KitItem[];
  hint: string;
}> = [
  {
    isNeeded: ({ angle }) => angle === 'top',
    oneOf: ['tripod', 'helper'],
    hint: 'A shot from straight above needs a tripod or someone to hold the phone.',
  },
  {
    isNeeded: ({ move }) => move === 'follow',
    oneOf: ['helper'],
    hint: 'A camera that follows you needs someone else to film.',
  },
];

/** What stands in the way of this shot, given what the creator has. */
export const missingKit = (shot: Camera, kit: readonly KitItem[]): string[] =>
  needs
    .filter(
      ({ isNeeded, oneOf }) =>
        isNeeded(shot) && !oneOf.some((item) => kit.includes(item)),
    )
    .map(({ hint }) => hint);

/** The nearest shot that works with what there is. */
export const fitToKit = <T extends Camera>(
  shot: T,
  kit: readonly KitItem[],
): T => ({
  ...shot,
  ...(missingKit({ ...shot, move: '' }, kit).length > 0
    ? { angle: 'high' }
    : {}),
  ...(missingKit({ ...shot, angle: '' }, kit).length > 0
    ? { move: 'still' }
    : {}),
});
