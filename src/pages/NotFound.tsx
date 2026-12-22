import { Link } from 'react-router-dom';

import { SiteFooter } from '../components/SiteFooter';
import { SiteHeader } from '../components/SiteHeader';
import { primaryButton, secondaryButton } from '../components/styles';
import { usePageMeta } from '../hooks/usePageMeta';

export default function NotFound() {
  usePageMeta('Page not found – HookLab.AI', '/');

  return (
    <div className="flex min-h-screen flex-col bg-bg text-primary">
      <SiteHeader />
      <main
        id="main"
        className="mx-auto w-full max-w-[1200px] flex-1 px-5 py-20 sm:px-8 sm:py-28"
      >
        <h1 className="max-w-[16ch] text-balance font-display text-4xl font-semibold leading-tight tracking-[-0.02em] sm:text-6xl">
          This page isn't here.
        </h1>
        <p className="mt-4 max-w-[45ch] text-base leading-7 text-secondary">
          The link may be old or mistyped. Your saved hooks and ideas are safe
          in the app.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link to="/app" className={primaryButton}>
            Open the app
          </Link>
          <Link to="/" className={secondaryButton}>
            Home page
          </Link>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
