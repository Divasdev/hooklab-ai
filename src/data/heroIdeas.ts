import type { CreatorType } from '../types/creator';
import { niches, type NicheIdea } from './niches';

export interface HeroIdea {
  type: CreatorType;
  idea: NicheIdea;
}

/** Types without their own page yet; hand-written, like the ones that have. */
const others: HeroIdea[] = [
  {
    type: 'beauty',
    idea: {
      title: 'One shirt, three days',
      hook: 'I wore the same shirt for three days. Nobody noticed.',
      shots: [
        'The shirt on a hanger, nothing else',
        'Each day, same spot, same pose',
        'The one thing you changed each time',
      ],
      youAdd: 'what people really said to you',
    },
  },
  {
    type: 'gaming',
    idea: {
      title: 'The mistake before the mistake',
      hook: 'You didn’t lose that fight. You lost it ten seconds earlier.',
      shots: [
        'The moment you lost, paused',
        'Rewind to the wrong turn',
        'The same spot, played right',
      ],
      youAdd: 'a clip of your own worst loss',
    },
  },
  {
    type: 'business',
    idea: {
      title: 'Packing one real order',
      hook: 'Someone in another city ordered this at 2 am.',
      shots: [
        'The order on your phone, name hidden',
        'Your hands packing it, no cuts',
        'The parcel leaving your door',
      ],
      youAdd: 'where it is going and when the order came',
    },
  },
];

/** One example for every creator type offered on the home page, in order. */
export const heroIdeas: HeroIdea[] = [
  ...niches.map(({ type, ideas }) => ({ type, idea: ideas[0] })),
  ...others,
];
