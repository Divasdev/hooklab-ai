import type { AuthError, Session } from '@supabase/supabase-js';

import { supabaseConfig } from '../config/supabase';
import { sessionKey } from '../lib/accountScope';
import { getSupabase } from '../lib/supabase';

export const minPasswordLength = 8;

/** A sign-in problem with a message that says what to do next. */
export class AuthProblem extends Error {
  constructor(
    message: string,
    readonly code: string = '',
  ) {
    super(message);
    this.name = 'AuthProblem';
  }
}

const problems: Record<string, string> = {
  invalid_credentials: "That email and password don't match. Check both.",
  email_not_confirmed:
    'Confirm your email first. Open the link we sent you, or ask for a new one.',
  user_already_exists: 'There is already an account for this email. Sign in.',
  email_exists: 'There is already an account for this email. Sign in.',
  weak_password: 'Choose a longer password that is harder to guess.',
  same_password: 'That is your current password. Choose a different one.',
  email_address_invalid: 'Check the email address.',
  validation_failed: 'Check the email address and password.',
  signup_disabled: 'New accounts are closed at the moment.',
  over_email_send_rate_limit:
    'Too many emails were sent. Wait a few minutes, then try again.',
  over_request_rate_limit: 'Too many tries. Wait a few minutes.',
  otp_expired: 'That link has expired or was already used. Ask for a new one.',
  flow_state_expired: 'That took too long. Start again.',
  flow_state_not_found: 'That link was already used. Sign in to continue.',
  bad_code_verifier: 'Open the link in the browser where you asked for it.',
  access_denied: 'Sign-in was cancelled.',
  session_expired: 'Your session ended. Sign in again.',
  session_not_found: 'Your session ended. Sign in again.',
  reauthentication_needed:
    'For your safety, sign out, sign in again, then change the password.',
};

const toProblem = (error: Partial<AuthError>): AuthProblem => {
  const { code = '', status, name } = error;
  if (name === 'AuthRetryableFetchError' || (status ?? 1) >= 500) {
    return new AuthProblem(
      "Couldn't reach the sign-in service. Check your connection and try again.",
      'offline',
    );
  }
  if (name === 'AuthPKCECodeVerifierMissingError') {
    return new AuthProblem(problems.bad_code_verifier, 'bad_code_verifier');
  }
  return new AuthProblem(
    problems[code] ??
      (status === 429
        ? problems.over_request_rate_limit
        : 'Something went wrong while signing in. Try again.'),
    code,
  );
};

const auth = async () => {
  try {
    return (await getSupabase()).auth;
  } catch {
    throw toProblem({ name: 'AuthRetryableFetchError' });
  }
};
const callbackUrl = (path: '/auth/callback' | '/reset-password'): string =>
  `${window.location.origin}${path}`;

export const signIn = async (
  email: string,
  password: string,
): Promise<void> => {
  const { error } = await (
    await auth()
  ).signInWithPassword({ email, password });
  if (error) throw toProblem(error);
};

/** True when the account works straight away, false when an email comes first. */
export const signUp = async (
  name: string,
  email: string,
  password: string,
): Promise<boolean> => {
  const { data, error } = await (
    await auth()
  ).signUp({
    email,
    password,
    options: {
      data: { full_name: name },
      emailRedirectTo: callbackUrl('/auth/callback'),
    },
  });
  if (error) throw toProblem(error);
  return data.session !== null;
};

export const resendConfirmation = async (email: string): Promise<void> => {
  const { error } = await (
    await auth()
  ).resend({
    type: 'signup',
    email,
    options: { emailRedirectTo: callbackUrl('/auth/callback') },
  });
  if (error) throw toProblem(error);
};

/** Leaves the page; the person comes back to /auth/callback. */
export const continueWithGoogle = async (): Promise<void> => {
  const { error } = await (
    await auth()
  ).signInWithOAuth({
    provider: 'google',
    options: { redirectTo: callbackUrl('/auth/callback') },
  });
  if (error) throw toProblem(error);
};

export const requestPasswordReset = async (email: string): Promise<void> => {
  const { error } = await (
    await auth()
  ).resetPasswordForEmail(email, {
    redirectTo: callbackUrl('/reset-password'),
  });
  if (error) throw toProblem(error);
};

/** Also signs out every other device, in case someone else had the old one. */
export const changePassword = async (password: string): Promise<void> => {
  const client = await auth();
  const { error } = await client.updateUser({ password });
  if (error) throw toProblem(error);
  await client.signOut({ scope: 'others' }).catch(() => undefined);
};

const emailLinkTypes = ['signup', 'email', 'recovery', 'email_change'] as const;

/**
 * Finishes a sign-in that left the page: Google, a confirmation email or a
 * password reset. Returns null when the address holds nothing to finish.
 */
export const finishRedirect = async (
  address: string,
): Promise<Session | null> => {
  const url = new URL(address);
  // Errors arrive in the query or after the "#", depending on the step.
  const inHash = new URLSearchParams(url.hash.slice(1));
  const read = (name: string): string =>
    url.searchParams.get(name) ?? inHash.get(name) ?? '';

  if (read('error') || read('error_code')) {
    throw toProblem({ code: read('error_code') || read('error') });
  }
  const code = read('code');
  if (code) {
    const { data, error } = await (await auth()).exchangeCodeForSession(code);
    if (error) throw toProblem(error);
    return data.session;
  }
  // Works in another browser too, for email templates that use token_hash.
  const tokenHash = read('token_hash');
  const type = emailLinkTypes.find((value) => value === read('type'));
  if (tokenHash && type) {
    const { data, error } = await (
      await auth()
    ).verifyOtp({ token_hash: tokenHash, type });
    if (error) throw toProblem(error);
    return data.session;
  }
  return null;
};

/** Signs out this device, even when the service can't be reached. */
export const signOut = async (): Promise<void> => {
  const { error } = await (
    await auth()
  )
    .signOut({ scope: 'local' })
    .catch((caught: unknown) => ({ error: caught }));
  if (error) {
    try {
      localStorage.removeItem(sessionKey);
    } catch {
      /* Storage is blocked, so nothing was kept there. */
    }
  }
};

/** Whether Google is switched on, so its button is never a dead end. */
export const isGoogleEnabled = async (): Promise<boolean> => {
  try {
    const response = await fetch(`${supabaseConfig.url}/auth/v1/settings`, {
      headers: { apikey: supabaseConfig.key },
    });
    const settings = (await response.json()) as {
      external?: { google?: unknown };
    };
    return settings.external?.google === true;
  } catch {
    return false;
  }
};
