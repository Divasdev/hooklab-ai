import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { AccountsUnavailable } from '../components/auth/AccountsUnavailable';
import { textLink } from '../components/styles';
import { accountsAvailable } from '../config/supabase';
import { usePageMeta } from '../hooks/usePageMeta';

interface AuthLayoutProps {
  title: string;
  children: ReactNode;
  /** One line under the title. */
  intro?: ReactNode;
}

/** The frame of every sign-in page: one column, one task. */
export function AuthLayout({ title, intro, children }: AuthLayoutProps) {
  usePageMeta(`${title} – HookLab.AI`, window.location.pathname);

  return (
    <div className="flex min-h-screen flex-col bg-bg text-primary">
      <header className="mx-auto flex h-16 w-full max-w-[1200px] items-center justify-between px-5 sm:px-8">
        <Link
          to="/"
          aria-label="HookLab.AI home"
          className="inline-flex min-h-11 items-center rounded-md font-mono text-xs font-medium uppercase tracking-[0.22em] text-amber focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber"
        >
          HookLab.AI
        </Link>
        <Link
          to="/app"
          className="inline-flex min-h-11 items-center rounded-md text-sm text-secondary transition-colors hover:text-cyan focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber"
        >
          Use without an account
        </Link>
      </header>
      <main className="mx-auto w-full max-w-[25rem] flex-1 px-5 pb-16 pt-[5vh] sm:pt-[9vh]">
        <h1 className="text-balance font-display text-[1.75rem] font-semibold leading-tight tracking-[-0.01em]">
          {title}
        </h1>
        {accountsAvailable ? (
          <>
            {intro ? (
              <p className="mt-2 text-sm leading-6 text-secondary">{intro}</p>
            ) : null}
            <div className="mt-7">{children}</div>
          </>
        ) : (
          <AccountsUnavailable />
        )}
        <p className="mt-10 text-xs leading-5 text-secondary">
          <Link to="/privacy" className={`${textLink} py-2`}>
            Privacy
          </Link>
          <span aria-hidden="true"> · </span>
          <Link to="/terms" className={`${textLink} py-2`}>
            Terms
          </Link>
        </p>
      </main>
    </div>
  );
}
