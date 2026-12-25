import { useState } from 'react';

import { useAutosave } from '../../hooks/useAutosave';
import { quietButton, textArea } from '../styles';
import { Field } from '../ui/Field';

interface AutosaveFieldProps {
  label: string;
  hint?: string;
  placeholder: string;
  initial: string;
  rows: number;
  max: number;
  /** Gives back what is stored now: others may have written in it, too. */
  onSave: (text: string, seen: string) => Promise<string>;
}

/** A longer text that saves itself, and says whether it has. */
export function AutosaveField({
  label,
  hint,
  placeholder,
  initial,
  rows,
  max,
  onSave,
}: AutosaveFieldProps) {
  const { text, state, change, flush } = useAutosave(initial, onSave);
  const [opened] = useState(initial);

  return (
    <div>
      <Field label={label} hint={hint} count={{ length: text.length, max }}>
        {(control) => (
          <textarea
            {...control}
            rows={rows}
            value={text}
            maxLength={max}
            placeholder={placeholder}
            onChange={(event) => change(event.target.value)}
            onBlur={() => void flush()}
            className={textArea}
          />
        )}
      </Field>
      <div role="status" className="mt-1 min-h-5 text-xs text-secondary">
        {state === 'failed' ? (
          <span className="text-amber">
            Not saved. Your text is still here.
            <button
              type="button"
              onClick={() => void flush()}
              className={`${quietButton} -my-3 ml-1 text-xs text-primary underline underline-offset-4`}
            >
              Save again
            </button>
          </span>
        ) : state === 'saved' ? (
          text === opened ? null : (
            'Saved'
          )
        ) : (
          'Saving…'
        )}
      </div>
    </div>
  );
}
