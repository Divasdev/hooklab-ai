import { useId, type ReactNode } from 'react';

import { fieldLabel } from '../styles';

export interface FieldControl {
  id: string;
  'aria-describedby'?: string;
  'aria-invalid'?: true;
}

interface FieldProps {
  label: string;
  hint?: ReactNode;
  error?: string;
  /** Shows how much room is left once the text gets close to the limit. */
  count?: { length: number; max: number };
  optional?: boolean;
  children: (control: FieldControl) => ReactNode;
}

/** A label, its control, and the hint or problem that belongs to it. */
export function Field({
  label,
  hint,
  error,
  count,
  optional = false,
  children,
}: FieldProps) {
  const id = useId();
  const described = [error && `${id}-error`, hint && `${id}-hint`]
    .filter(Boolean)
    .join(' ');
  const nearLimit = count && count.length > count.max * 0.8;

  return (
    <div className="min-w-0">
      <label htmlFor={id} className={fieldLabel}>
        {label}
        {optional ? <span className="font-normal"> (optional)</span> : null}
      </label>
      {children({
        id,
        'aria-describedby': described || undefined,
        'aria-invalid': error ? true : undefined,
      })}
      {error ? (
        <p
          id={`${id}-error`}
          role="alert"
          className="mt-1.5 text-sm leading-5 text-amber"
        >
          {error}
        </p>
      ) : null}
      {hint || nearLimit ? (
        <div className="mt-1.5 flex justify-between gap-4 text-xs leading-5 text-secondary">
          <p id={`${id}-hint`}>{hint}</p>
          {nearLimit ? (
            <p
              className={`shrink-0 tabular-nums ${count.length >= count.max ? 'text-amber' : ''}`}
            >
              {count.length} of {count.max}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
