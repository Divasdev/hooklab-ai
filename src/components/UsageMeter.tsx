import { Link } from 'react-router-dom';

import { useAuth } from '../hooks/useAuth';
import type { AccountStatus } from '../types/plans';
import { formatResetIn, remaining } from '../utils/account';
import { trackEvent } from '../utils/analytics';

interface UsageMeterProps {
  status: AccountStatus | null;
}

const openPlan = (): void => trackEvent('pro_interest', { source: 'app' });

/** One quiet line under the main button: what is left today, and the plan. */
export function UsageMeter({ status }: UsageMeterProps) {
  const inAccount = useAuth().status === 'signedIn';
  const left = remaining(status, 'generate');
  const isPro = status?.plan === 'pro';
  const limit = status?.usage.generate?.limit;

  if (left === 0 && status) {
    return (
      <div
        role="status"
        className="rounded-lg border border-amber/40 bg-amber/10 px-4 py-3"
      >
        <p className="text-sm font-semibold text-primary">
          That's today's {limit} {isPro ? '' : 'free '}cuts.
        </p>
        <p className="mt-1 text-sm leading-6 text-secondary">
          New cuts come back in {formatResetIn(status.resetAt)}. Everything you
          already made still works: copy, save, practise, export.
        </p>
        {isPro ? null : (
          <Link
            to="/app/you#plan"
            onClick={openPlan}
            className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-amber underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
          >
            See Pro limits
          </Link>
        )}
      </div>
    );
  }

  return (
    <p className="flex flex-wrap items-center justify-center gap-x-2 text-center text-xs text-muted">
      <span>
        {left === null
          ? isPro
            ? 'Pro'
            : inAccount
              ? 'Free plan'
              : 'Free, no sign-up'
          : `${left} of ${limit} ${isPro ? 'Pro' : 'free'} cuts left today`}
      </span>
      <span aria-hidden="true">·</span>
      <Link
        to="/app/you#plan"
        onClick={openPlan}
        className="-my-3 inline-flex min-h-11 items-center underline underline-offset-4 transition-colors hover:text-amber focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
      >
        {isPro ? 'Pro plan' : 'Plan and Pro key'}
      </Link>
    </p>
  );
}
