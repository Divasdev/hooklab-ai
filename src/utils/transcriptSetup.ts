import { languages, type HookLanguage } from '../types/hooks';
import { postLimits } from '../types/publishing';
import { createId, createLocalStore } from './localStore';
import { isRecord } from './scripts';

/**
 * A transcript that isn't saved yet. It stays in this browser, so a refresh
 * keeps it, and its id makes two presses of the button one transcript.
 */
export interface TranscriptSetup {
  id: string;
  title: string;
  language: HookLanguage | null;
  /** May be longer than fits: the creator chooses what to leave out. */
  text: string;
}

export const newTranscriptSetup = (): TranscriptSetup => ({
  id: createId(),
  title: '',
  language: null,
  text: '',
});

const cut = (value: unknown, max: number): string =>
  typeof value === 'string' ? value.slice(0, max) : '';

export const transcriptSetupStore = createLocalStore(
  'hooklab_transcript_setup',
  (value): TranscriptSetup | null =>
    isRecord(value) && typeof value.id === 'string' && value.id
      ? {
          id: value.id.slice(0, 80),
          title: cut(value.title, postLimits.title),
          language: languages.find((name) => name === value.language) ?? null,
          text: cut(value.text, 200_000),
        }
      : null,
);

/** The first words, for a transcript nobody named. */
export const titleForTranscript = (text: string): string => {
  const line = text.trim().replace(/\s+/g, ' ');
  return line.length <= 60
    ? line
    : `${line.slice(0, 60).replace(/\s+\S*$/u, '')}…`;
};
