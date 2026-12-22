import { useEffect, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';

import { isAppPath } from '../config/routes';
import { ErrorBoundary } from './ErrorBoundary';

/** Starts each page at the top; in-page anchors are left alone. */
export function ScrollToTop() {
  const { pathname } = useLocation();

  useEffect(() => {
    // The app keeps each page's own place.
    if (!isAppPath(pathname)) window.scrollTo(0, 0);
  }, [pathname]);

  return null;
}

export function PageFallback() {
  return (
    <main className="grid min-h-screen place-items-center bg-bg">
      <p
        role="status"
        className="font-mono text-xs uppercase tracking-[0.22em] text-amber motion-safe:animate-skeletonShimmer"
      >
        HookLab.AI
      </p>
    </main>
  );
}

/** A broken page shows an error; going to another page clears it. */
export function RouteErrorBoundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return <ErrorBoundary resetKey={pathname}>{children}</ErrorBoundary>;
}
