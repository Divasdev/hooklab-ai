import { useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';

import { GoogleButton } from '../../components/auth/GoogleButton';
import { InboxNotice } from '../../components/auth/InboxNotice';
import { PasswordField } from '../../components/auth/PasswordField';
import { SubmitButton } from '../../components/auth/SubmitButton';
import { isEmail, useAuthForm } from '../../components/auth/useAuthForm';
import { Notice } from '../../components/Notice';
import { field, quietButton, textLink } from '../../components/styles';
import { Field } from '../../components/ui/Field';
import { useAuth } from '../../hooks/useAuth';
import { AuthLayout } from '../../layouts/AuthLayout';
import {
  AuthProblem,
  minPasswordLength,
  resendConfirmation,
  signUp,
} from '../../services/authService';
import { rememberReturnPath, safeReturnPath } from '../../utils/returnPath';

export function Signup() {
  const { status, connect } = useAuth();
  const [params] = useSearchParams();
  const next = safeReturnPath(params.get('next'));
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [waiting, setWaiting] = useState(false);

  const { busy, problem, setProblem, submit } = useAuthForm(async () => {
    if (!name.trim()) throw new AuthProblem('Tell us what to call you.');
    if (!isEmail(email)) throw new AuthProblem('Check the email address.');
    if (password.length < minPasswordLength) {
      throw new AuthProblem(
        `Use at least ${minPasswordLength} characters for the password.`,
      );
    }
    // The confirmation email can be opened an hour later in a new tab.
    rememberReturnPath(next);
    if (await signUp(name.trim(), email.trim(), password)) await connect();
    else setWaiting(true);
  });

  if (status === 'signedIn') return <Navigate to={next} replace />;

  const query = params.has('next') ? `?next=${encodeURIComponent(next)}` : '';
  const signInLink = (
    <Link to={`/login${query}`} className={`${textLink} py-2`}>
      Sign in
    </Link>
  );

  if (waiting) {
    return (
      <AuthLayout title="Check your inbox">
        <InboxNotice onResend={() => resendConfirmation(email.trim())}>
          <p>
            Open the link we sent to{' '}
            <strong className="break-words font-medium text-primary">
              {email.trim()}
            </strong>{' '}
            to finish. It can take a minute, and it may land in spam.
          </p>
        </InboxNotice>
        <button
          type="button"
          onClick={() => setWaiting(false)}
          className={`${quietButton} -mx-2 mt-3`}
        >
          Use a different email
        </button>
        <p className="mt-6 text-sm text-secondary">
          Already have an account with this email? {signInLink}
        </p>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Create your account"
      intro="Keep projects, scripts, saved hooks and your creator profile together, on every device you sign in on. Free."
    >
      <form noValidate onSubmit={submit} className="space-y-5">
        <Field label="Your name">
          {(control) => (
            <input
              {...control}
              type="text"
              value={name}
              autoComplete="name"
              required
              maxLength={80}
              onChange={(event) => setName(event.target.value)}
              className={field}
            />
          )}
        </Field>
        <Field label="Email">
          {(control) => (
            <input
              {...control}
              type="email"
              value={email}
              autoComplete="email"
              inputMode="email"
              required
              maxLength={254}
              onChange={(event) => setEmail(event.target.value)}
              className={field}
            />
          )}
        </Field>
        <PasswordField
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
          hint={`At least ${minPasswordLength} characters.`}
        />
        {problem ? <Notice>{problem.message}</Notice> : null}
        <SubmitButton
          busy={busy}
          label="Create account"
          busyLabel="Creating your account…"
        />
      </form>
      <GoogleButton
        next={next}
        onProblem={(message) => setProblem(new AuthProblem(message))}
      />
      <p className="mt-8 text-sm text-secondary">
        Already have an account? {signInLink}
      </p>
    </AuthLayout>
  );
}
