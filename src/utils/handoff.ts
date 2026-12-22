import type {
  HistoryEntry,
  HookLanguage,
  Mode,
  Platform,
} from '../types/hooks';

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
    }
  | { kind: 'restore'; entry: HistoryEntry };

export type OpenCreate = (handoff: CreateHandoff) => void;
