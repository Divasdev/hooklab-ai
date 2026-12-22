import { niches } from '../data/niches';

export interface PageMeta {
  path: string;
  title: string;
  description: string;
}

export const homeMeta: PageMeta = {
  path: '/',
  title: 'HookLab.AI – Video Ideas and Hooks for Content Creators',
  description:
    'Your AI-powered content workspace: video ideas that fit what you make, each with a first line and a shot list. English, Hinglish or Hindi. Free, no sign-up.',
};

export const privacyMeta: PageMeta = {
  path: '/privacy',
  title: 'Privacy – HookLab.AI',
  description:
    'What HookLab.AI sends to the AI, what an account stores, what stays in your browser, and what is counted.',
};

export const termsMeta: PageMeta = {
  path: '/terms',
  title: 'Terms of use – HookLab.AI',
  description: 'The rules for using HookLab.AI, free and Pro.',
};

export const nicheMetas: PageMeta[] = niches.map((niche) => ({
  path: `/for/${niche.slug}`,
  title: niche.title,
  description: niche.description,
}));

/** Every page search engines may list; the sitemap is built from this. */
export const publicPages: PageMeta[] = [
  homeMeta,
  ...nicheMetas,
  privacyMeta,
  termsMeta,
];
