import { useState } from 'react';
import { Link } from 'react-router-dom';

import { InboxNotice } from '../../components/auth/InboxNotice';
import { SubmitButton } from '../../components/auth/SubmitButton';
import { isEmail, useAuthForm } from '../../components/auth/useAuthForm';
import { Notice } from '../../components/Notice';
import { field, textLink } from '../../components/styles';
import { Field } from '../../components/ui/Field';
import { useAuth } from '../../hooks/useAuth';
import { AuthLayout } from '../../layouts/AuthLayout';
import { AuthProblem, requestPasswordReset } from '../../services/authService';

export function ForgotPassword() {
  const { user } = useAuth();
  const [email, setEmail] = useState(user?.email ?? '');
  const [sent, setSent] = useState(false);

  const { busy, problem, submit } = useAuthForm(async () => {
    if (!isEmail(email)) throw new AuthProblem('Check the email address.');
    await requestPasswordReset(email.trim());
    setSent(true);
  });

  if (sent) {
    return (
      <AuthLayout title="Check your inbox">
        <InboxNotice onResend={() => requestPasswordReset(email.trim())}>
          {/* Never says whether the account exists. */}
          <p>
            If{' '}
            <strong className="break-words font-medium text-primary">
              {email.trim()}
            </strong>{' '}
            has an account, a link to choose a new password is on its way. Open
            it on this device.
          </p>
        </InboxNotice>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Reset your password"
      intro="Type the email you signed up with and we'll send you a link."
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
        {problem ? <Notice>{problem.message}</Notice> : null}
        <SubmitButton busy={busy} label="Send the link" busyLabel="Sending…" />
      </form>
      <p className="mt-8 text-sm text-secondary">
        <Link to="/login" className={`${textLink} py-2`}>
          Back to sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
