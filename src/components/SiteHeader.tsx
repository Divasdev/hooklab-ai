import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { accountsAvailable } from '../config/supabase';
import { useAuth } from '../hooks/useAuth';
import { trackEvent } from '../utils/analytics';

const mainLink =
  'ml-1 inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-lg border border-amber/70 px-4 text-sm font-semibold text-amber transition hover:bg-amber hover:text-bg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber';

/** The way in: the workspace, an account, or the app as it is for everyone. */
function EnterLinks() {
  const { status } = useAuth();

  if (status !== 'signedOut') {
    return (
      <Link
        to="/dashboard"
        onClick={() => trackEvent('landing_cta', { cta: 'nav_workspace' })}
        className={mainLink}
      >
        Open workspace
      </Link>
    );
  }
  if (!accountsAvailable) {
    return (
      <Link
        to="/app"
        onClick={() => trackEvent('landing_cta', { cta: 'nav' })}
        className={mainLink}
      >
        Open the app
      </Link>
    );
  }
  return (
    <>
      <Link
        to="/login"
        className="inline-flex min-h-11 items-center whitespace-nowrap rounded-md px-3 text-sm text-secondary transition-colors hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber"
      >
        Sign in
      </Link>
      <Link
        to="/signup"
        onClick={() => trackEvent('landing_cta', { cta: 'nav_signup' })}
        className={mainLink}
      >
        Get started
      </Link>
    </>
  );
}

/** The bar on every page outside the app. */
export function SiteHeader({ children }: { children?: ReactNode }) {
  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-amber focus:px-4 focus:py-2 focus:text-bg"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-40 border-b border-border bg-bg">
        <div className="mx-auto flex h-16 w-full max-w-[1200px] items-center justify-between px-5 sm:px-8">
          <Link
            to="/"
            className="font-mono text-xs font-medium uppercase tracking-[0.22em] text-amber focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber"
          >
            HookLab.AI
          </Link>
          <nav aria-label="Main" className="flex items-center gap-1 sm:gap-2">
            {children}
            <EnterLinks />
          </nav>
        </div>
      </header>
    </>
  );
}
