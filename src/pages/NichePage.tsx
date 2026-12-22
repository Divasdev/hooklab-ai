import { ArrowRight, PencilLine } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';

import { SiteFooter } from '../components/SiteFooter';
import { SiteHeader } from '../components/SiteHeader';
import { findNiche } from '../data/niches';
import { usePageMeta } from '../hooks/usePageMeta';
import { planLimits } from '../types/plans';
import { trackEvent } from '../utils/analytics';
import NotFound from './NotFound';

const container = 'mx-auto w-full max-w-[1200px] px-5 sm:px-8';
const heading =
  'text-balance font-display text-[clamp(1.75rem,3.6vw,2.6rem)] font-semibold leading-[1.1] tracking-[-0.02em] text-primary';
const mainButton =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-amber px-6 text-base font-semibold text-bg transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber';

export default function NichePage() {
  const { slug } = useParams();
  const niche = findNiche(slug);
  usePageMeta(niche?.title ?? '', `/for/${slug ?? ''}`, niche?.description);

  if (!niche) return <NotFound />;

  const setup = `/app/setup?type=${niche.type}`;
  const start = (cta: string) => () =>
    trackEvent('landing_cta', { cta: `${cta}_${niche.slug}` });

  return (
    <div className="min-h-screen bg-bg text-primary">
      <SiteHeader />
      <main id="main">
        <section className={`${container} pb-14 pt-12 sm:pb-20 sm:pt-20`}>
          <h1 className="max-w-[17ch] text-balance font-display text-[clamp(2.3rem,6.4vw,4.25rem)] font-semibold leading-[1] tracking-[-0.03em]">
            {niche.heading}
          </h1>
          <p className="text-pretty mt-6 max-w-[38rem] text-base leading-7 text-secondary sm:text-lg sm:leading-8">
            {niche.intro}
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
            <Link
              to={setup}
              onClick={start('niche_top')}
              className={mainButton}
            >
              Get ideas for my videos
              <ArrowRight size={18} aria-hidden="true" />
            </Link>
            <p className="text-sm text-secondary">
              Free, no sign-up. {planLimits.free.ideas} sets of ideas a day.
            </p>
          </div>
        </section>

        <section
          className="border-t border-border"
          aria-labelledby="niche-ideas"
        >
          <div className={`${container} py-14 sm:py-20`}>
            <h2 id="niche-ideas" className={heading}>
              Three to start with
            </h2>
            <ol className="mt-8 border-t border-border">
              {niche.ideas.map((idea) => (
                <li
                  key={idea.title}
                  className="grid gap-x-12 gap-y-5 border-b border-border py-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]"
                >
                  <div>
                    <h3 className="text-base font-medium text-secondary">
                      {idea.title}
                    </h3>
                    <p className="mt-2 max-w-[24ch] text-balance font-display text-[clamp(1.4rem,3vw,2rem)] font-semibold leading-[1.2] text-primary">
                      “{idea.hook}”
                    </p>
                    <p className="mt-4 flex gap-2 text-sm leading-6 text-amber">
                      <PencilLine
                        size={15}
                        aria-hidden="true"
                        className="mt-1 shrink-0"
                      />
                      <span>
                        <span className="font-semibold">You add:</span>{' '}
                        {idea.youAdd}
                      </span>
                    </p>
                  </div>
                  <div>
                    <h4 className="text-sm font-semibold text-primary">
                      Shots to film
                    </h4>
                    <ul className="mt-2 list-disc space-y-1.5 pl-5 text-base leading-7 text-secondary marker:text-muted">
                      {idea.shots.map((shot) => (
                        <li key={shot}>{shot}</li>
                      ))}
                    </ul>
                  </div>
                </li>
              ))}
            </ol>
            <p className="mt-4 text-sm text-secondary">
              We wrote these by hand. The app writes new ones for your own topic
              and language.
            </p>
          </div>
        </section>

        <section className="on-amber bg-amber text-bg">
          <div className={`${container} py-14 sm:py-20`}>
            <h2 className="text-balance font-display text-[clamp(1.9rem,4.6vw,3.2rem)] font-semibold leading-[1.02] tracking-[-0.025em]">
              First lines for {niche.who}
            </h2>
            <dl className="mt-8 border-t border-bg/25">
              {niche.hooks.map((hook) => (
                <div
                  key={hook.text}
                  className="grid gap-x-10 gap-y-1.5 border-b border-bg/25 py-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,0.7fr)] lg:items-baseline"
                >
                  <dt
                    lang={hook.language === 'English' ? 'en' : 'hi'}
                    className="font-display text-[clamp(1.2rem,2.6vw,1.75rem)] font-semibold leading-[1.25]"
                  >
                    {hook.text}
                  </dt>
                  <dd className="text-base font-medium leading-7">
                    {hook.why}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section aria-labelledby="niche-habits">
          <div
            className={`${container} grid gap-x-16 gap-y-8 py-14 sm:py-20 lg:grid-cols-[minmax(0,0.7fr)_minmax(0,1.3fr)]`}
          >
            <h2 id="niche-habits" className={heading}>
              What helps more than another idea
            </h2>
            <dl className="border-t border-border">
              {niche.habits.map((habit) => (
                <div key={habit.name} className="border-b border-border py-5">
                  <dt className="font-display text-lg font-semibold text-primary">
                    {habit.name}
                  </dt>
                  <dd className="mt-1 max-w-[60ch] text-base leading-7 text-secondary">
                    {habit.detail}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section className="border-t border-border">
          <div className={`${container} py-16 sm:py-24`}>
            <h2 className="max-w-[20ch] text-balance font-display text-[clamp(1.9rem,5vw,3.4rem)] font-semibold leading-[1.02] tracking-[-0.025em]">
              Now for your own videos.
            </h2>
            <Link
              to={setup}
              onClick={start('niche_end')}
              className={`${mainButton} mt-7`}
            >
              Get my first six ideas
              <ArrowRight size={18} aria-hidden="true" />
            </Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
