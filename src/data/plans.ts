import { planLimits, type MeteredAction } from '../types/plans';

/** In the order a creator uses them. */
export const actionLabels: Record<MeteredAction, string> = {
  ideas: 'Idea sets',
  generate: 'Cuts',
  rewrite: 'Rewrites',
  expand: 'Scripts and outlines',
  ask: 'Questions',
  plan: 'Weekly plans',
  voice: 'Voice updates',
};

export const labelledActions = Object.keys(actionLabels) as MeteredAction[];

const { pro } = planLimits;

/** What only Pro has. Every line is a feature that exists and is enforced. */
export const proFeatures: string[] = [
  'My Voice: hooks and ideas written the way you talk',
  'New ideas for the free places in your week, fitted to your goals and filming time',
  'New hooks learn from the ones that worked for you',
];

/** The same with its daily limits, for the home page. */
export const proPoints: string[] = [
  ...proFeatures,
  `${pro.generate} cuts, ${pro.ideas} idea sets and ${pro.ask} questions a day`,
  `${pro.rewrite} rewrites and ${pro.expand} scripts or outlines a day`,
];
