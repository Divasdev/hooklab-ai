import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';

import { Notice } from '../components/Notice';
import {
  primaryButton,
  quietButton,
  secondaryButton,
  textLink,
} from '../components/styles';
import { SkeletonRows } from '../components/ui/Skeleton';
import { aRole, invitationProblems, roleHints } from '../data/teams';
import { useAuth } from '../hooks/useAuth';
import { AuthLayout } from '../layouts/AuthLayout';
import { setTeamId } from '../lib/accountScope';
import { cloudKeys, queryClient } from '../lib/queryClient';
import { cloudMessage, linkMessage } from '../services/cloud';
import { acceptInvitation, readInvitation } from '../services/teamService';
import type { InvitationPreview, InvitationProblem } from '../types/teams';
import { describeDay, toDay } from '../utils/dates';
import { homePath } from '../utils/returnPath';
import {
  forgetInvitation,
  keepInvitation,
  readSecret,
  waitingInvitation,
} from '../utils/secretLinks';

type View =
  | { step: 'loading' }
  | { step: 'open'; preview: InvitationPreview }
  | { step: 'over'; problem: InvitationProblem }
  | { step: 'failed'; message: string };

/**
 * Where an invitation link leads. It says who invites to what before anything
 * happens, and only the invited address can accept.
 */
export default function Join() {
  const { hash } = useLocation();
  const navigate = useNavigate();
  const { status, user, signOut } = useAuth();
  // The link itself, or the one from before signing in.
  const [token] = useState(() => readSecret(hash) ?? waitingInvitation());
  const [view, setView] = useState<View>({ step: 'loading' });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  // Out of the address bar, the history and any screenshot.
  useEffect(() => {
    if (token) keepInvitation(token);
    if (hash) void navigate('/join', { replace: true });
  }, [token, hash, navigate]);

  const load = useCallback((): void => {
    if (!token) return setView({ step: 'over', problem: 'unknown' });
    setView({ step: 'loading' });
    readInvitation(token).then(
      (answer) => {
        if (answer.status === 'open') {
          setView({ step: 'open', preview: answer });
          return;
        }
        forgetInvitation();
        setView({ step: 'over', problem: answer.status });
      },
      (error: unknown) =>
        setView({ step: 'failed', message: linkMessage(error) }),
    );
  }, [token]);
  useEffect(load, [load]);

  const accept = async (): Promise<void> => {
    if (!token) return;
    setBusy(true);
    setProblem('');
    try {
      const answer = await acceptInvitation(token);
      if (answer.status === 'joined') {
        forgetInvitation();
        // The app isn't open yet, so it starts in the team's workspace, with a
        // list of teams that has the new one in it.
        if (user)
          queryClient.removeQueries({ queryKey: cloudKeys.teams(user.id) });
        setTeamId(answer.team);
        void navigate(homePath, { replace: true });
        return;
      }
      if (answer.status !== 'other_address') forgetInvitation();
      setView({ step: 'over', problem: answer.status });
    } catch (error) {
      setProblem(cloudMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const signedIn = status === 'signedIn' && user;
  if (view.step === 'loading' || status === 'loading') {
    return (
      <AuthLayout title="Team invitation">
        <SkeletonRows label="Reading the invitation" />
      </AuthLayout>
    );
  }
  if (view.step === 'failed') {
    return (
      <AuthLayout title="Team invitation">
        <Notice
          action={
            <button type="button" onClick={load} className={quietButton}>
              Try again
            </button>
          }
        >
          {view.message}
        </Notice>
      </AuthLayout>
    );
  }
  if (view.step === 'over') {
    const { title, text } = invitationProblems[view.problem];
    return (
      <AuthLayout title={title} intro={text}>
        {view.problem === 'other_address' && signedIn ? (
          <>
            <p className="text-sm leading-6 text-secondary">
              You are signed in as{' '}
              <span className="break-words text-primary">{user.email}</span>.
            </p>
            <button
              type="button"
              onClick={() => {
                // The invitation is still kept, for the right account.
                setView({ step: 'loading' });
                void signOut().then(load);
              }}
              className={`${secondaryButton} mt-4`}
            >
              Sign out and use another account
            </button>
          </>
        ) : (
          <Link to={signedIn ? homePath : '/login'} className={secondaryButton}>
            {signedIn ? 'Go to your workspace' : 'Sign in'}
          </Link>
        )}
      </AuthLayout>
    );
  }

  const { team, role, inviter, email, expiresAt } = view.preview;
  return (
    <AuthLayout
      title={`Join “${team}”`}
      intro={`${inviter || 'Someone'} invites you to work together on HookLab.AI.`}
    >
      <dl className="space-y-4 text-sm leading-6">
        <div>
          <dt className="font-medium text-secondary">
            You join as {aRole(role)}
          </dt>
          <dd className="text-primary">{roleHints[role]}</dd>
        </div>
        <div>
          <dt className="font-medium text-secondary">What the team sees</dt>
          <dd className="text-primary">
            Your display name and what you make in the team. Its admins also see
            your email address. Your own projects stay private.
          </dd>
        </div>
        <div>
          <dt className="font-medium text-secondary">For</dt>
          <dd className="break-words text-primary">
            {email}, until {describeDay(toDay(new Date(expiresAt)))}
          </dd>
        </div>
      </dl>
      {problem ? (
        <div className="mt-5">
          <Notice>{problem}</Notice>
        </div>
      ) : null}
      {signedIn ? (
        <div className="mt-6">
          <button
            type="button"
            disabled={busy}
            onClick={() => void accept()}
            className={`${primaryButton} w-full`}
          >
            {busy ? 'Joining…' : 'Join the team'}
          </button>
          <p className="mt-3 break-words text-sm leading-6 text-secondary">
            As {user.email}.{' '}
            <Link to={homePath} className={textLink}>
              Not now
            </Link>
          </p>
        </div>
      ) : (
        <div className="mt-6 space-y-3">
          <Link to="/login?next=%2Fjoin" className={`${primaryButton} w-full`}>
            Sign in to join
          </Link>
          <Link
            to="/signup?next=%2Fjoin"
            className={`${secondaryButton} w-full`}
          >
            Create an account
          </Link>
          <p className="text-sm leading-6 text-secondary">
            Use the address the invitation was sent to.
          </p>
        </div>
      )}
    </AuthLayout>
  );
}
