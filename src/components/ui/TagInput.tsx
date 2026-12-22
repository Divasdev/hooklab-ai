import { X } from 'lucide-react';
import { useRef, useState } from 'react';

import { field, secondaryButton } from '../styles';
import { Field } from './Field';

interface TagInputProps {
  label: string;
  hint?: string;
  error?: string;
  placeholder?: string;
  values: string[];
  max: number;
  maxLength: number;
  onChange: (values: string[]) => void;
}

/** A short list of the creator's own words. Enter or a comma adds one. */
export function TagInput({
  label,
  hint,
  error,
  placeholder,
  values,
  max,
  maxLength,
  onChange,
}: TagInputProps) {
  const [text, setText] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const full = values.length >= max;

  const add = (raw: string): void => {
    const known = new Set(values.map((value) => value.toLocaleLowerCase()));
    const added: string[] = [];
    for (const part of raw.split(',')) {
      const value = part.trim().replace(/\s+/g, ' ').slice(0, maxLength);
      if (value && !known.has(value.toLocaleLowerCase())) {
        known.add(value.toLocaleLowerCase());
        added.push(value);
      }
    }
    if (added.length > 0) onChange([...values, ...added].slice(0, max));
    setText('');
  };

  return (
    <div>
      <Field
        label={label}
        error={error}
        hint={full ? `That's all ${max}. Remove one to add another.` : hint}
      >
        {(control) => (
          <div className="flex gap-2">
            <input
              {...control}
              ref={inputRef}
              type="text"
              value={text}
              disabled={full}
              maxLength={maxLength}
              placeholder={full ? undefined : placeholder}
              enterKeyHint="done"
              onChange={(event) => {
                if (event.target.value.includes(',')) add(event.target.value);
                else setText(event.target.value);
              }}
              onKeyDown={(event) => {
                // Enter also ends a word in Hindi and other input methods.
                if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  add(text);
                }
                if (event.key === 'Backspace' && !text && values.length > 0) {
                  onChange(values.slice(0, -1));
                }
              }}
              // What was typed counts, even when Add was never pressed.
              onBlur={() => text.trim() && add(text)}
              className={field}
            />
            <button
              type="button"
              disabled={full || !text.trim()}
              onClick={() => {
                add(text);
                inputRef.current?.focus();
              }}
              className={`${secondaryButton} shrink-0`}
            >
              Add
            </button>
          </div>
        )}
      </Field>
      {values.length > 0 ? (
        <ul aria-label={label} className="mt-2.5 flex flex-wrap gap-2">
          {values.map((value) => (
            <li
              key={value}
              className="inline-flex max-w-full items-center rounded-full border border-white/15 pl-3.5 text-sm text-primary"
            >
              <span className="min-w-0 break-words py-1.5">{value}</span>
              <button
                type="button"
                aria-label={`Remove ${value}`}
                onClick={() => {
                  onChange(values.filter((item) => item !== value));
                  inputRef.current?.focus();
                }}
                className="grid h-11 w-10 shrink-0 place-items-center rounded-full text-secondary transition-colors hover:text-red focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-amber"
              >
                <X size={14} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
