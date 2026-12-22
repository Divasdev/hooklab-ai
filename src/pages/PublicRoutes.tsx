import type { ComponentType } from 'react';
import { Route, Routes } from 'react-router-dom';

import Landing from './Landing';

interface PublicRoutesProps {
  Legal: ComponentType<{ kind: 'privacy' | 'terms' }>;
  NichePage: ComponentType;
  NotFound: ComponentType;
  /** Left out when pages are rendered at build time. */
  App?: ComponentType;
}

/**
 * The site map in code. The browser passes pages that load on demand; the
 * build passes the pages themselves, so both always show the same thing.
 */
export function PublicRoutes({
  Legal,
  NichePage,
  NotFound,
  App,
}: PublicRoutesProps) {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      {App ? <Route path="/app/*" element={<App />} /> : null}
      <Route path="/for/:slug" element={<NichePage />} />
      <Route path="/privacy" element={<Legal kind="privacy" />} />
      <Route path="/terms" element={<Legal kind="terms" />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
