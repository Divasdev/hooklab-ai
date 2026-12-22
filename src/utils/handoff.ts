import type {
  HistoryEntry,
  HookLanguage,
  Mode,
  Platform,
} from '../types/hooks';
import type { ProjectRef } from '../types/projects';

/** A past run, with the project it was made for when there was one. */
export type OpenedEntry = HistoryEntry & { projectId?: string | null };

/** What another page passes to Create when the creator wants hooks for it. */
export type CreateHandoff =
  | {
      kind: 'write';
      script: string;
      hookB?: string;
      platform?: Platform;
      language?: HookLanguage;
      mode?: Mode;
      /** The real detail only the creator can add; shown above the text. */
      fillIn?: string;
      /** The project these hooks are for. Left out, they are for none. */
      project?: ProjectRef;
    }
  | { kind: 'restore'; entry: OpenedEntry };

export type OpenCreate = (handoff: CreateHandoff) => void;
