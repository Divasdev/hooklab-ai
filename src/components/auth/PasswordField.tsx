import { Eye, EyeOff } from 'lucide-react';
import { useState } from 'react';

import { field } from '../styles';
import { Field } from '../ui/Field';

interface PasswordFieldProps {
  label?: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: 'current-password' | 'new-password';
  hint?: string;
  error?: string;
}

export function PasswordField({
  label = 'Password',
  value,
  onChange,
  autoComplete,
  hint,
  error,
}: PasswordFieldProps) {
  const [shown, setShown] = useState(false);
  const Icon = shown ? EyeOff : Eye;

  return (
    <Field label={label} hint={hint} error={error}>
      {(control) => (
        <div className="relative">
          <input
            {...control}
            type={shown ? 'text' : 'password'}
            value={value}
            autoComplete={autoComplete}
            autoCapitalize="off"
            spellCheck={false}
            required
            maxLength={72}
            onChange={(event) => onChange(event.target.value)}
            className={`${field} pr-12`}
          />
          <button
            type="button"
            aria-label={shown ? 'Hide password' : 'Show password'}
            onClick={() => setShown((current) => !current)}
            className="absolute right-0 top-0 grid h-11 w-11 place-items-center rounded-md text-secondary transition-colors hover:text-cyan focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-amber"
          >
            <Icon size={17} aria-hidden="true" />
          </button>
        </div>
      )}
    </Field>
  );
}
