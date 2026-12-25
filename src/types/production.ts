/** How much of the subject is in the frame. */
export const shotSizes = ['wide', 'medium', 'close', 'detail'] as const;
export type ShotSize = (typeof shotSizes)[number];

/** Where the camera looks from. */
export const shotAngles = ['eye', 'low', 'high', 'top', 'pov'] as const;
export type ShotAngle = (typeof shotAngles)[number];

export const cameraMoves = ['still', 'handheld', 'push', 'follow'] as const;
export type CameraMove = (typeof cameraMoves)[number];

/** What a creator has besides the phone itself. */
export const kitItems = ['tripod', 'light', 'mic', 'gimbal', 'helper'] as const;
export type KitItem = (typeof kitItems)[number];

export const textSizes = ['small', 'medium', 'large'] as const;
export type TextSize = (typeof textSizes)[number];

/** Where the text on screen sits: its middle, in percent of the frame. */
export interface TextPlacement {
  x: number;
  y: number;
  size: TextSize;
  /** A dark box behind it, for busy backgrounds. */
  box: boolean;
}

export interface ListItem {
  id: string;
  text: string;
}

/** How one scene is filmed. Belongs to the scene's id, not to its place. */
export interface Shot {
  size: ShotSize | '';
  angle: ShotAngle | '';
  move: CameraMove | '';
  /** Scenes with the same place are filmed together. */
  place: string;
  props: string;
  note: string;
  broll: ListItem[];
  text: TextPlacement;
}

/** What is decided before filming. A copied project takes this along. */
export interface ProductionPlan {
  kit: KitItem[];
  /** Anything else that limits filming, such as "small room, noisy evenings". */
  limits: string;
  shots: Record<string, Shot>;
  checklist: ListItem[];
}

export interface Take {
  id: string;
  sceneId: string;
  /** The one to use when editing. */
  good: boolean;
  note: string;
  /** How long it ran, when the teleprompter measured it. */
  seconds: number | null;
  at: string;
}

/** What has happened while filming. */
export interface ProductionProgress {
  takes: Take[];
  /** Ids of finished checklist and B-roll items. */
  done: Record<string, true>;
}

export interface ProductionContent {
  plan: ProductionPlan;
  progress: ProductionProgress;
}

export interface Production extends ProductionContent {
  scriptId: string;
  /** Goes up with every save. 0 means nothing was saved yet. */
  revision: number;
}

/** What the AI suggests for one scene. */
export interface ShotIdea {
  size: ShotSize;
  angle: ShotAngle;
  move: CameraMove;
  props: string;
  broll: string[];
}

export const productionLimits = {
  limits: 300,
  place: 80,
  props: 200,
  note: 600,
  item: 160,
  broll: 8,
  checklist: 30,
  takes: 300,
  takeNote: 200,
  /** Notes of deleted scenes are kept too, so this is above the scene limit. */
  shots: 90,
} as const;
