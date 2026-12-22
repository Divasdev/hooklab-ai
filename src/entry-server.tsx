import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom';

import { publicPages } from './config/pages';
import { site } from './config/site';
import Legal from './pages/Legal';
import NichePage from './pages/NichePage';
import NotFound from './pages/NotFound';
import { PublicRoutes } from './pages/PublicRoutes';

/** Used by scripts/prerender.mjs to write each public page as plain HTML. */
export const renderPage = (path: string): string =>
  renderToString(
    <StaticRouter location={path}>
      <PublicRoutes Legal={Legal} NichePage={NichePage} NotFound={NotFound} />
    </StaticRouter>,
  );

export { publicPages, site };
