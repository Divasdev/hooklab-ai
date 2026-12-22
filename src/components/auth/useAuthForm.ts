import { useState, type FormEvent } from 'react';

import { AuthProblem } from '../../services/authService';

/** Runs one form at a time and keeps the problem it ran into. */
export const useAuthForm = (run: () => Promise<void>) => {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<AuthProblem | null>(null);

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setProblem(null);
    run()
      .catch((error: unknown) =>
        setProblem(
          error instanceof AuthProblem
            ? error
            : new AuthProblem('Something went wrong. Try again.'),
        ),
      )
      .finally(() => setBusy(false));
  };
  return { busy, problem, setProblem, submit };
};

export const isEmail = (value: string): boolean =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
