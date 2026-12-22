import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { PasswordField } from '../../components/auth/PasswordField';
import { SubmitButton } from '../../components/auth/SubmitButton';
import { useAuthForm } from '../../components/auth/useAuthForm';
import { Notice } from '../../components/Notice';
import { primaryButton } from '../../components/styles';
import { useAuth } from '../../hooks/useAuth';
import { AuthLayout } from '../../layouts/AuthLayout';
import {
  AuthProblem,
  changePassword,
  minPasswordLength,
} from '../../services/authService';
import { homePath } from '../../utils/returnPath';
import { showToast } from '../../utils/toast';
import { useFinishRedirect } from './useFinishRedirect';

/** Opened from the password email, which signs the person in for this. */
export function ResetPassword() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const outcome = useFinishRedirect();
  const [password, setPassword] = useState('');

  const { busy, problem, submit } = useAuthForm(async () => {
    if (password.length < minPasswordLength) {
      throw new AuthProblem(
        `Use at least ${minPasswordLength} characters for the password.`,
      );
    }
    await changePassword(password);
    showToast('New password saved. Other devices are signed out.');
    void navigate(homePath, { replace: true });
  });

  if (outcome.step === 'working') {
    return (
      <AuthLayout title="Choose a new password">
        <p role="status" className="text-sm text-secondary">
          Checking your link…
        </p>
      </AuthLayout>
    );
  }

  if (outcome.step === 'failed' || !user) {
    return (
      <AuthLayout title="This link doesn't work">
        <Notice>
          {outcome.step === 'failed'
            ? outcome.message
            : 'Open the newest link from your email, on the device where you asked for it.'}
        </Notice>
        <Link to="/forgot-password" className={`${primaryButton} mt-6`}>
          Ask for a new link
        </Link>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Choose a new password" intro={`For ${user.email}.`}>
      <form noValidate onSubmit={submit} className="space-y-5">
        {/* Lets password managers save it for the right account. */}
        <input
          type="email"
          autoComplete="username"
          value={user.email}
          readOnly
          hidden
        />
        <PasswordField
          label="New password"
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
          hint={`At least ${minPasswordLength} characters. Other devices will be signed out.`}
        />
        {problem ? <Notice>{problem.message}</Notice> : null}
        <SubmitButton busy={busy} label="Save password" busyLabel="Saving…" />
      </form>
    </AuthLayout>
  );
}
