import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { trackEvent } from '../utils/analytics';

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
            <Link
              to="/app"
              onClick={() => trackEvent('landing_cta', { cta: 'nav' })}
              className="ml-1 inline-flex min-h-11 items-center gap-2 rounded-lg border border-amber/70 px-4 text-sm font-semibold text-amber transition hover:bg-amber hover:text-bg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
            >
              Open the app
            </Link>
          </nav>
        </div>
      </header>
    </>
  );
}
