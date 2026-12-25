/** A text and whether the creator approved it for brands. */
export interface KitText {
  text: string;
  approved: boolean;
}
export interface KitItems {
  items: string[];
  approved: boolean;
}

/** A number the creator typed, with the day it was true. */
export interface KitNumber {
  id: string;
  label: string;
  value: string;
  day: string | null;
  approved: boolean;
}

export interface KitPost {
  id: string;
  title: string;
  link: string;
  approved: boolean;
}

export const kitTexts = ['name', 'bio', 'audience', 'contact'] as const;
export type KitTextName = (typeof kitTexts)[number];
export const kitLists = ['topics', 'platforms'] as const;
export type KitListName = (typeof kitLists)[number];

/** What could go to a brand. Only what is approved ever leaves this page. */
export type MediaKit = Record<KitTextName, KitText> &
  Record<KitListName, KitItems> & {
    numbers: KitNumber[];
    posts: KitPost[];
  };

export const kitLimits = {
  name: 80,
  bio: 600,
  audience: 600,
  contact: 254,
  items: 12,
  item: 80,
  numbers: 12,
  numberLabel: 80,
  numberValue: 40,
  posts: 8,
  postTitle: 120,
  postLink: 500,
} as const;
