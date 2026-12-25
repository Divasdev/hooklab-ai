import type { ComponentType } from 'react';
import { Route, Routes } from 'react-router-dom';

import { accountPaths } from '../config/routes';
import type { AuthPageKind } from './auth';
import Landing from './Landing';

interface PublicRoutesProps {
  Legal: ComponentType<{ kind: 'privacy' | 'terms' }>;
  NichePage: ComponentType;
  NotFound: ComponentType;
  /** Left out when pages are rendered at build time. */
  App?: ComponentType;
  AuthPage?: ComponentType<{ kind: AuthPageKind }>;
  /** Pages behind a link with a secret in it. */
  Join?: ComponentType;
  Review?: ComponentType;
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
  AuthPage,
  Join,
  Review,
}: PublicRoutesProps) {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      {App ? (
        // One element for all of them, so the app stays open between pages and
        // hooks being written are never lost. It decides who may see what.
        <Route element={<App />}>
          {['/app/*', ...accountPaths].map((path) => (
            <Route key={path} path={path} element={null} />
          ))}
        </Route>
      ) : null}
      {AuthPage ? (
        <>
          <Route path="/login" element={<AuthPage key="in" kind="login" />} />
          <Route path="/signup" element={<AuthPage key="up" kind="signup" />} />
          <Route
            path="/forgot-password"
            element={<AuthPage key="forgot" kind="forgot" />}
          />
          <Route
            path="/reset-password"
            element={<AuthPage key="reset" kind="reset" />}
          />
          <Route
            path="/auth/callback"
            element={<AuthPage key="callback" kind="callback" />}
          />
        </>
      ) : null}
      {Join ? <Route path="/join" element={<Join />} /> : null}
      {Review ? <Route path="/review" element={<Review />} /> : null}
      <Route path="/for/:slug" element={<NichePage />} />
      <Route path="/privacy" element={<Legal kind="privacy" />} />
      <Route path="/terms" element={<Legal kind="terms" />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
