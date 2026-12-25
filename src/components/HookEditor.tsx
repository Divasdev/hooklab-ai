import { useId, useState } from 'react';

import { minHookLength } from '../types/hooks';
import { maxHookLength } from '../utils/hookSet';
import { estimateSpeakSeconds, speakFit } from '../utils/speakTime';
import { primaryButton, quietButton, textArea } from './styles';
import { GrowingText } from './ui/GrowingText';

interface HookEditorProps {
  text: string;
  hookWindow: number;
  onSave: (text: string) => void;
  onCancel: () => void;
}

/** Changes the words of a hook in place, with the time counted along. */
export function HookEditor({
  text,
  hookWindow,
  onSave,
  onCancel,
}: HookEditorProps) {
  const [draft, setDraft] = useState(text);
  const id = useId();
  const seconds = estimateSpeakSeconds(draft);
  const fit = speakFit(seconds, hookWindow);
  const isValid = draft.trim().length >= minHookLength;

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (isValid) onSave(draft);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          onCancel();
        } else if (
          event.key === 'Enter' &&
          !event.shiftKey &&
          // Hindi keyboards use Enter to pick a word.
          !event.nativeEvent.isComposing &&
          isValid
        ) {
          event.preventDefault();
          onSave(draft);
        }
      }}
    >
      <label htmlFor={id} className="sr-only">
        Words of this hook
      </label>
      <GrowingText
        id={id}
        autoFocus
        value={draft}
        maxLength={maxHookLength}
        aria-describedby={`${id}-time`}
        onChange={(event) => setDraft(event.target.value)}
        className={`${textArea} font-display text-lg font-semibold leading-7`}
      />
      <p
        id={`${id}-time`}
        className={`mt-1.5 text-sm tabular-nums ${fit === 'over' ? 'text-red' : 'text-secondary'}`}
      >
        About {seconds} s,{' '}
        {fit === 'over'
          ? `${Math.round((seconds - hookWindow) * 10) / 10} s over ${hookWindow} s`
          : `fits ${hookWindow} s`}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="submit" disabled={!isValid} className={primaryButton}>
          Save the words
        </button>
        <button type="button" onClick={onCancel} className={quietButton}>
          Cancel
        </button>
      </div>
    </form>
  );
}
