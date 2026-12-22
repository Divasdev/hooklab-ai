import { useState } from 'react';

import { useAuth } from '../../hooks/useAuth';
import {
  AuthProblem,
  changePassword,
  minPasswordLength,
  signIn,
} from '../../services/authService';
import { showToast } from '../../utils/toast';
import { PasswordField } from '../auth/PasswordField';
import { useAuthForm } from '../auth/useAuthForm';
import { Notice } from '../Notice';
import { primaryButton, quietButton, secondaryButton } from '../styles';

/** Changing the password, or adding one to an account that uses Google. */
export function PasswordForm() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const hasPassword = user?.hasPassword ?? false;

  const close = (): void => {
    setOpen(false);
    setCurrent('');
    setNext('');
  };
  const { busy, problem, setProblem, submit } = useAuthForm(async () => {
    if (!user) return;
    if (next.length < minPasswordLength) {
      throw new AuthProblem(
        `Use at least ${minPasswordLength} characters for the new password.`,
      );
    }
    if (hasPassword) {
      // An unlocked screen alone must not be enough to take over an account.
      await signIn(user.email, current).catch((error: unknown) => {
        throw error instanceof AuthProblem &&
          error.code === 'invalid_credentials'
          ? new AuthProblem("That isn't your current password.")
          : error;
      });
    }
    await changePassword(next);
    close();
    showToast('New password saved. Other devices are signed out.');
  });

  if (!open) {
    return (
      <div>
        {hasPassword ? null : (
          <p className="mb-3 text-sm leading-6 text-secondary">
            You sign in with Google. Add a password to sign in with your email
            too.
          </p>
        )}
        <button
          type="button"
          onClick={() => {
            setProblem(null);
            setOpen(true);
          }}
          className={secondaryButton}
        >
          {hasPassword ? 'Change password' : 'Add a password'}
        </button>
      </div>
    );
  }

  return (
    <form noValidate onSubmit={submit} className="max-w-sm space-y-4">
      <input
        type="email"
        autoComplete="username"
        value={user?.email ?? ''}
        readOnly
        hidden
      />
      {hasPassword ? (
        <PasswordField
          label="Current password"
          value={current}
          onChange={setCurrent}
          autoComplete="current-password"
        />
      ) : null}
      <PasswordField
        label="New password"
        value={next}
        onChange={setNext}
        autoComplete="new-password"
        hint={`At least ${minPasswordLength} characters. Other devices will be signed out.`}
      />
      {problem ? <Notice>{problem.message}</Notice> : null}
      <div className="flex gap-3">
        <button type="submit" disabled={busy} className={primaryButton}>
          {busy ? 'Saving…' : 'Save password'}
        </button>
        <button type="button" onClick={close} className={quietButton}>
          Cancel
        </button>
      </div>
    </form>
  );
}
