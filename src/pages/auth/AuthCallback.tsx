import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { Notice } from '../../components/Notice';
import { primaryButton } from '../../components/styles';
import { useAuth } from '../../hooks/useAuth';
import { AuthLayout } from '../../layouts/AuthLayout';
import { takeReturnPath } from '../../utils/returnPath';
import { useFinishRedirect } from './useFinishRedirect';

/** Google and the confirmation email send people back here. */
export function AuthCallback() {
  const { status } = useAuth();
  const navigate = useNavigate();
  const outcome = useFinishRedirect();
  const finished =
    status === 'signedIn' &&
    (outcome.step === 'done' || outcome.step === 'nothing');

  useEffect(() => {
    if (finished) void navigate(takeReturnPath(), { replace: true });
  }, [finished, navigate]);

  if (outcome.step === 'working' || finished) {
    return (
      <AuthLayout title="Signing you in">
        <p role="status" className="text-sm text-secondary">
          One moment…
        </p>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="That didn't work">
      <Notice>
        {outcome.step === 'failed'
          ? outcome.message
          : outcome.step === 'done'
            ? "Couldn't reach your account. Check your connection and sign in."
            : 'This link is incomplete. Open it again from the email, or sign in.'}
      </Notice>
      <Link to="/login" className={`${primaryButton} mt-6`}>
        Go to sign in
      </Link>
    </AuthLayout>
  );
}
