import type {
  HookLanguage,
  HookScores,
  HookWindow,
  Platform,
} from './hooks.js';

export const contentTypes = [
  'talking_head',
  'voiceover',
  'tutorial',
  'vlog',
  'skit',
  'demo',
  'text_on_screen',
] as const;
export type ContentType = (typeof contentTypes)[number];

export const projectStatuses = [
  'idea',
  'in_progress',
  'ready_to_record',
  'recorded',
  'published',
] as const;
export type ProjectStatus = (typeof projectStatuses)[number];

/** One video, from the idea to the posted clip. */
export interface Project {
  id: string;
  title: string;
  description: string;
  platform: Platform;
  contentType: ContentType;
  status: ProjectStatus;
  originalIdea: string;
  notes: string;
  isFavorite: boolean;
  /** Set while the project is archived; the status stays what it was. */
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  /** The team it belongs to, or null for the person's own. */
  teamId: string | null;
  /** The creator it is made for, or null for the workspace's first one. */
  creatorProfileId: string | null;
}

export type ProjectFields = Pick<
  Project,
  | 'title'
  | 'description'
  | 'platform'
  | 'contentType'
  | 'originalIdea'
  | 'notes'
>;
/** The texts of a project that people write in at the same time. */
export type ProjectTexts = Partial<Pick<Project, 'originalIdea' | 'notes'>>;

export type ProjectChange = Partial<
  ProjectFields &
    Pick<Project, 'status' | 'isFavorite' | 'archivedAt' | 'creatorProfileId'>
>;

/** Enough to say which project hooks belong to. */
export type ProjectRef = Pick<Project, 'id' | 'title'>;

export interface ProjectHook {
  id: string;
  text: string;
  framework: string;
  platform: Platform;
  language: HookLanguage | null;
  scores: HookScores | null;
  why: string;
  onScreenText: string;
  visual: string;
  hookWindow: HookWindow | null;
  isSelected: boolean;
  createdAt: string;
}

export type NewProjectHook = Pick<
  ProjectHook,
  'text' | 'framework' | 'platform'
> &
  Partial<
    Pick<
      ProjectHook,
      'language' | 'scores' | 'why' | 'onScreenText' | 'visual' | 'hookWindow'
    >
  >;

export const projectLimits = {
  title: 120,
  description: 500,
  idea: 3000,
  notes: 5000,
} as const;
