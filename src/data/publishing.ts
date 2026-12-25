import type { Platform } from '../types/hooks';
import type { CheckItem, PostPiece } from '../types/publishing';

interface TextRule {
  max: number;
  /** YouTube counts a description in bytes, and a Hindi letter has three. */
  inBytes?: true;
}

/**
 * What each app accepts, as it was in December 2026. Instagram and TikTok have
 * no title of their own; there it is the text on the cover.
 */
export const platformRules: Record<
  Platform,
  { title: TextRule | null; caption: TextRule }
> = {
  'YouTube Shorts': {
    title: { max: 100 },
    caption: { max: 5000, inBytes: true },
  },
  'Instagram Reels': { title: null, caption: { max: 2200 } },
  TikTok: { title: null, caption: { max: 2200 } },
};

/** More hashtags than this don't help, and apps differ in what they allow. */
export const suggestedTags = 5;

/** What the app calls each piece: as a heading, and in a sentence. */
export const pieceNames = (
  platform: Platform,
  piece: PostPiece,
): { label: string; name: string } => {
  const isYouTube = platform === 'YouTube Shorts';
  const names: Record<PostPiece, { label: string; name: string }> = {
    titles: isYouTube
      ? { label: 'Title', name: 'title' }
      : { label: 'Text on the cover', name: 'cover text' },
    caption: isYouTube
      ? { label: 'Description', name: 'description' }
      : { label: 'Caption', name: 'caption' },
    script: { label: 'Short script', name: 'short script' },
    slides: { label: 'Carousel', name: 'carousel' },
  };
  return names[piece];
};

type Item = Omit<CheckItem, 'done'>;

const everywhere: Item[] = [
  { id: 'watched', text: 'Watch the whole video once with sound' },
  { id: 'facts', text: 'Prices, names and dates are right' },
  { id: 'words', text: 'Text on screen is spelled right and not covered' },
];

/** What a new version starts with. Each list can be changed. */
export const checklists: Record<Platform, Item[]> = {
  'YouTube Shorts': [
    ...everywhere,
    { id: 'title', text: 'Title pasted' },
    { id: 'caption', text: 'Description and hashtags pasted' },
    { id: 'audience', text: 'Made for kids: yes or no chosen' },
    { id: 'paid', text: 'Paid promotion switched on, if someone paid' },
  ],
  'Instagram Reels': [
    ...everywhere,
    { id: 'cover', text: 'Cover chosen, its text fits the profile grid' },
    { id: 'caption', text: 'Caption and hashtags pasted' },
    { id: 'tagged', text: 'People and place tagged' },
    { id: 'paid', text: 'Paid partnership label on, if someone paid' },
  ],
  TikTok: [
    ...everywhere,
    { id: 'cover', text: 'Cover chosen' },
    { id: 'caption', text: 'Caption and hashtags pasted' },
    { id: 'music', text: 'The sound may be used for this kind of post' },
    { id: 'paid', text: 'Content disclosure on, if someone paid' },
  ],
};
