import { useState } from 'react';
import { Link, Navigate, useLocation, useSearchParams } from 'react-router-dom';

import { GoogleButton } from '../../components/auth/GoogleButton';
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
  resendConfirmation,
  signIn,
} from '../../services/authService';
import { rememberReturnPath, safeReturnPath } from '../../utils/returnPath';

export function Login() {
  const { status, connect } = useAuth();
  const [params] = useSearchParams();
  const state = useLocation().state as { expired?: unknown } | null;
  const next = safeReturnPath(params.get('next'));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [resent, setResent] = useState(false);

  const { busy, problem, setProblem, submit } = useAuthForm(async () => {
    setResent(false);
    if (!isEmail(email)) throw new AuthProblem('Check the email address.');
    if (!password) throw new AuthProblem('Type your password.');
    await signIn(email.trim(), password);
    await connect();
  });

  if (status === 'signedIn') return <Navigate to={next} replace />;

  const query = params.has('next') ? `?next=${encodeURIComponent(next)}` : '';

  return (
    <AuthLayout
      title="Sign in"
      intro={
        state?.expired === true
          ? 'Your session ended. Sign in to continue where you were.'
          : undefined
      }
    >
      <form noValidate onSubmit={submit} className="space-y-5">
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
        <div>
          <PasswordField
            value={password}
            onChange={setPassword}
            autoComplete="current-password"
          />
          <Link
            to="/forgot-password"
            className={`${quietButton} -mx-2 -mb-3 mt-1`}
          >
            Forgot your password?
          </Link>
        </div>
        {problem ? (
          <Notice
            action={
              problem.code === 'email_not_confirmed' ? (
                <button
                  type="button"
                  className={quietButton}
                  onClick={() => {
                    rememberReturnPath(next);
                    resendConfirmation(email.trim()).then(
                      () => {
                        setProblem(null);
                        setResent(true);
                      },
                      (error: unknown) => {
                        if (error instanceof AuthProblem) setProblem(error);
                      },
                    );
                  }}
                >
                  Send a new link
                </button>
              ) : null
            }
          >
            {problem.message}
          </Notice>
        ) : null}
        {resent ? (
          <p role="status" className="text-sm leading-6 text-secondary">
            A new link is on its way to {email.trim()}.
          </p>
        ) : null}
        <SubmitButton busy={busy} label="Sign in" busyLabel="Signing in…" />
      </form>
      <GoogleButton
        next={next}
        onProblem={(message) => setProblem(new AuthProblem(message))}
      />
      <p className="mt-8 text-sm text-secondary">
        New here?{' '}
        <Link to={`/signup${query}`} className={`${textLink} py-2`}>
          Create an account
        </Link>
      </p>
    </AuthLayout>
  );
}
