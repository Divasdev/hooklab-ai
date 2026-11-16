import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

/** Starts each page at the top; in-page anchors are left alone. */
export function ScrollToTop() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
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
