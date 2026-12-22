import { Link } from 'react-router-dom';

import { site } from '../config/site';
import { niches } from '../data/niches';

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
          <p className="mt-3 text-sm leading-6 text-secondary">
            Ideas and opening lines for short videos. Scores are AI estimates,
            not predictions of views. Not affiliated with YouTube, Instagram or
            TikTok.
          </p>
        </div>
        <nav
          aria-label="Ideas by topic"
          className="grid grid-cols-2 gap-x-8 md:justify-items-start"
        >
          {niches.map((niche) => (
            <Link
              key={niche.slug}
              to={`/for/${niche.slug}`}
              className={linkClass}
            >
              For {niche.who}
            </Link>
          ))}
        </nav>
        <nav
          aria-label="Footer"
          className="flex flex-wrap gap-x-6 md:flex-col md:items-start"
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
