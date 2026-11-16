import { Link } from 'react-router-dom';

import { site } from '../config/site';

const linkClass =
  'inline-flex min-h-11 items-center text-sm text-secondary transition-colors hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber';

export function SiteFooter() {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 px-5 py-10 sm:px-8 md:flex-row md:items-start md:justify-between">
        <div className="max-w-[26rem]">
          <p className="font-mono text-xs font-medium uppercase tracking-[0.22em] text-amber">
            HookLab.AI
          </p>
          <p className="mt-3 text-sm leading-6 text-muted">
            Opening lines for short-form video. Scores are AI estimates, not
            predictions of views. Not affiliated with YouTube, Instagram or
            TikTok.
          </p>
        </div>
        <nav
          aria-label="Footer"
          className="flex flex-wrap gap-x-6 gap-y-1 md:justify-end"
        >
          <Link to="/app" className={linkClass}>
            Open the app
          </Link>
          <Link to="/#pricing" className={linkClass}>
            Pricing
          </Link>
          <Link to="/privacy" className={linkClass}>
            Privacy
          </Link>
          <Link to="/terms" className={linkClass}>
            Terms
          </Link>
          {site.contactEmail ? (
            <a href={`mailto:${site.contactEmail}`} className={linkClass}>
              Contact
            </a>
          ) : null}
        </nav>
      </div>
    </footer>
  );
}
