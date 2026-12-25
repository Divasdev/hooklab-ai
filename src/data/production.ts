import type { Platform } from '../types/hooks';
import type {
  CameraMove,
  KitItem,
  ListItem,
  ShotAngle,
  ShotSize,
  TextSize,
} from '../types/production';

export const shotSizeLabels: Record<ShotSize, string> = {
  wide: 'Wide: you and the place',
  medium: 'Medium: from the waist up',
  close: 'Close: your face',
  detail: 'Detail: hands or an object',
};
export const shotAngleLabels: Record<ShotAngle, string> = {
  eye: 'Eye level',
  low: 'From below',
  high: 'From above',
  top: 'Straight down',
  pov: 'Through your eyes',
};
export const cameraMoveLabels: Record<CameraMove, string> = {
  still: 'Still',
  handheld: 'Handheld',
  push: 'Moving closer',
  follow: 'Following you',
};
/** The part before the colon, for lists. */
export const shortLabel = (label: string): string => label.split(':')[0];

export const kitLabels: Record<KitItem, string> = {
  tripod: 'Tripod or stand',
  light: 'Light',
  mic: 'Microphone',
  gimbal: 'Gimbal',
  helper: 'Someone to help',
};

export const textSizeLabels: Record<TextSize, string> = {
  small: 'Small',
  medium: 'Medium',
  large: 'Large',
};
/** Height of the letters, in percent of the frame's width. */
export const textSizeScale: Record<TextSize, number> = {
  small: 5,
  medium: 7,
  large: 9.5,
};

/** Fixed ids: the same list started on two devices stays one list. */
export const firstChecklist: ListItem[] = [
  { id: 'start-battery', text: 'Phone charged, with room for the videos' },
  { id: 'start-lens', text: 'Lens wiped' },
  { id: 'start-quiet', text: 'Notifications off' },
  { id: 'start-test', text: 'Test clip watched: sound and light are fine' },
];

/**
 * How much of each edge the app may cover with its own text and buttons, in
 * percent of a 9:16 frame. These are the cautious margins given for ads: Meta's
 * for Reels, and what TikTok's and Google's own templates measure. The apps
 * change them without notice, so the screen calls them approximate.
 */
export const coveredEdges: Record<
  Platform,
  { top: number; bottom: number; left: number; right: number }
> = {
  'Instagram Reels': { top: 14, bottom: 35, left: 6, right: 6 },
  'YouTube Shorts': { top: 15, bottom: 35, left: 4.4, right: 17.8 },
  TikTok: { top: 12.5, bottom: 34.4, left: 11.1, right: 11.1 },
};
