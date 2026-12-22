import { planLimits, type MeteredAction } from '../types/plans';

/** In the order a creator uses them. */
export const actionLabels: Record<MeteredAction, string> = {
  ideas: 'Idea sets',
  generate: 'Cuts',
  rewrite: 'Rewrites',
  expand: 'Script outlines',
  ask: 'Questions',
  plan: 'Weekly plans',
  voice: 'Voice updates',
};

export const labelledActions = Object.keys(actionLabels) as MeteredAction[];

const { pro } = planLimits;

/** What Pro adds. Every line is a feature that exists and is enforced. */
export const proPoints: string[] = [
  'My Voice: hooks and ideas written the way you talk',
  'A weekly plan with calendar export',
  'New hooks learn from the ones that worked for you',
  `${pro.generate} cuts, ${pro.ideas} idea sets and ${pro.ask} questions a day`,
  `${pro.rewrite} rewrites and ${pro.expand} script outlines a day`,
];
