import React, { Suspense } from 'react';
import ReactDOM from 'react-dom/client';
import { Analytics } from '@vercel/analytics/react';
import { BrowserRouter } from 'react-router-dom';

import {
  PageFallback,
  RouteErrorBoundary,
  ScrollToTop,
} from './components/RouteHelpers';
import { isAppPath, isAuthPath, isLinkPath } from './config/routes';
import { PublicRoutes } from './pages/PublicRoutes';
import { AuthProvider } from './providers/AuthProvider';
import { publicAddress } from './utils/analytics';
import { lazyPage } from './utils/lazyPage';
import './index.css';

// The app and the smaller pages load on demand so the home page stays light.
const App = lazyPage(() => import('./App'));
const AuthPage = lazyPage(() => import('./pages/auth'));
const Join = lazyPage(() => import('./pages/Join'));
const Review = lazyPage(() => import('./pages/Review'));
const Legal = lazyPage(() => import('./pages/Legal'));
const NichePage = lazyPage(() => import('./pages/NichePage'));
const NotFound = lazyPage(() => import('./pages/NotFound'));

const preloadPage = (pathname: string): Promise<void> => {
  if (pathname === '/') return Promise.resolve();
  if (isAppPath(pathname)) return App.preload();
  if (isAuthPath(pathname)) return AuthPage.preload();
  if (isLinkPath(pathname)) {
    return (pathname.startsWith('/join') ? Join : Review).preload();
  }
  if (/^\/(privacy|terms)\/?$/.test(pathname)) return Legal.preload();
  if (pathname.startsWith('/for/')) return NichePage.preload();
  return NotFound.preload();
};

/**
 * The home page is already moving as plain HTML when the app replaces it. The
 * app's copy starts that far in, so the entrance plays once.
 */
const carryHeroOn = (): void => {
  const [animation] =
    document.querySelector('.hero-word')?.getAnimations?.() ?? [];
  const moving = animation?.currentTime;
  if (typeof moving === 'number') {
    document.documentElement.style.setProperty(
      '--hero-elapsed',
      `${Math.round(moving)}ms`,
    );
  }
};

const start = (): void => {
  carryHeroOn();
  ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
    <React.StrictMode>
      <BrowserRouter>
        <ScrollToTop />
        <RouteErrorBoundary>
          <AuthProvider>
            <Suspense fallback={<PageFallback />}>
              <PublicRoutes
                App={App}
                AuthPage={AuthPage}
                Join={Join}
                Review={Review}
                Legal={Legal}
                NichePage={NichePage}
                NotFound={NotFound}
              />
            </Suspense>
          </AuthProvider>
        </RouteErrorBoundary>
        <Analytics
          beforeSend={(event) => ({ ...event, url: publicAddress(event.url) })}
        />
      </BrowserRouter>
    </React.StrictMode>,
  );
};

// If the code can't be fetched, rendering anyway shows the error screen.
preloadPage(window.location.pathname).then(start, start);
