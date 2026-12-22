import {
  ArrowRight,
  Check,
  ChevronDown,
  Flame,
  PencilLine,
  Scissors,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';

import { HookStrip } from '../components/landing/HookStrip';
import { ProOffer } from '../components/ProOffer';
import { SiteFooter } from '../components/SiteFooter';
import { SiteHeader } from '../components/SiteHeader';
import { homeMeta } from '../config/pages';
import { site } from '../config/site';
import { creatorLabels } from '../data/creators';
import {
  compareSample,
  demoHooks,
  faqs,
  languageLabels,
  roastSample,
} from '../data/landingDemo';
import { niches } from '../data/niches';
import { proPoints } from '../data/plans';
import { usePageMeta } from '../hooks/usePageMeta';
import type { CreatorType } from '../types/creator';
import { languages } from '../types/hooks';
import { planLimits } from '../types/plans';
import { trackEvent } from '../utils/analytics';
import { readDraft, writeDraft } from '../utils/draft';
import { parseSharedHook } from '../utils/shareLink';

const minIdeaLength = 20;
const free = planLimits.free;

const primaryButton =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-amber px-6 text-base font-semibold text-bg transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber';
const typeChip =
  'inline-flex min-h-12 items-center rounded-full border border-white/20 px-4 text-base text-primary transition hover:border-amber hover:text-amber focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber';
const sectionHeading =
  'text-balance font-display text-[clamp(1.9rem,4.4vw,3.1rem)] font-semibold leading-[1.04] tracking-[-0.02em] text-primary';
const container = 'mx-auto w-full max-w-[1200px] px-5 sm:px-8';

const exampleIdea = niches[0].ideas[0];

const heroTypes: CreatorType[] = [
  'travel',
  'food',
  'fitness',
  'education',
  'finance',
  'tech',
  'beauty',
  'gaming',
  'business',
];

const steps = [
  {
    verb: 'Say what you make',
    body: 'Three questions: what your videos are about, where you post, and the language you speak in them. No account.',
  },
  {
    verb: 'Pick an idea',
    body: 'Six videos you could film this week, each with a first line and a shot list. Pass on one and it stays gone.',
  },
  {
    verb: 'Film it',
    body: 'Get ten openings for the one you picked, practise the best against a timer, then hit record.',
  },
];

const included = [
  {
    term: 'Ideas for today',
    detail:
      'Tell it you are in Jaipur until Sunday, or that the gym is closed, and the ideas change with it.',
  },
  {
    term: 'Ask',
    detail:
      'Stuck on a script, a shot or a reply to a brand? Ask, in your own words. It already knows what you make.',
  },
  {
    term: 'Hooks with a first frame',
    detail:
      'Every opening line comes with on-screen text, a first shot and how long it takes to say.',
  },
  {
    term: 'Honest numbers',
    detail:
      'If a line contains a price or a figure you never gave, HookLab points at it, so you never say a made-up number on camera.',
  },
  {
    term: 'What worked',
    detail:
      'Mark what you posted and how it did, and see which kinds of openings work for you.',
  },
  {
    term: 'My Voice and weekly plan',
    detail:
      'With Pro, it learns to write the way you talk and lays out your week, ready for your calendar.',
  },
];

export default function Landing() {
  const location = useLocation();
  const navigate = useNavigate();
  const [idea, setIdea] = useState('');
  const [ideaError, setIdeaError] = useState<string | null>(null);

  usePageMeta(homeMeta.title, homeMeta.path, homeMeta.description);

  useEffect(() => {
    if (!location.hash) return;
    document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }, [location.hash]);

  // Shared hooks used to open at /?h=…; the tool now lives at /app/create.
  if (parseSharedHook(location.search)) {
    return <Navigate to={`/app/create${location.search}`} replace />;
  }

  const openApp = (cta: string, to = '/app/create'): void => {
    trackEvent('landing_cta', { cta });
    void navigate(to);
  };

  const submitIdea = (event: FormEvent): void => {
    event.preventDefault();
    const text = idea.trim();

    if (text.length === 0) {
      openApp('hero_empty');
      return;
    }

    if (text.length < minIdeaLength) {
      setIdeaError(
        `Add a little more: at least ${minIdeaLength} characters, so the hooks have something to work with.`,
      );
      return;
    }

    writeDraft({
      ...readDraft(),
      script: text.slice(0, 3000),
      hookB: '',
      mode: 'generate',
    });
    openApp('hero_idea', '/app/create?run=1');
  };

  return (
    <div className="min-h-screen bg-bg text-primary">
      <SiteHeader>
        <a
          href="#how"
          className="hidden min-h-11 items-center rounded-md px-3 text-sm text-secondary transition-colors hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber sm:inline-flex"
        >
          How it works
        </a>
        <a
          href="#pricing"
          className="inline-flex min-h-11 items-center rounded-md px-3 text-sm text-secondary transition-colors hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber"
        >
          Pricing
        </a>
        <a
          href="#faq"
          className="hidden min-h-11 items-center rounded-md px-3 text-sm text-secondary transition-colors hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber sm:inline-flex"
        >
          FAQ
        </a>
      </SiteHeader>

      <main id="main">
        <section
          className={`${container} grid items-center gap-x-14 gap-y-12 pb-16 pt-10 sm:pt-14 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:pb-24 lg:pt-20`}
        >
          <div className="min-w-0">
            <h1 className="text-balance font-display text-[clamp(2.75rem,9.5vw,5.25rem)] font-semibold leading-[0.95] tracking-[-0.03em]">
              Know what to film <span className="text-amber">today.</span>
            </h1>
            <p className="text-pretty mt-5 max-w-[34rem] text-base leading-7 text-secondary sm:text-lg sm:leading-8">
              HookLab learns what you make, then gives you video ideas that fit,
              each with a first line and a shot list. In English, Hinglish or
              Hindi.
            </p>
            <h2
              id="hero-types"
              className="mt-8 text-base font-semibold text-primary"
            >
              What kind of videos do you make?
            </h2>
            <ul
              aria-labelledby="hero-types"
              className="mt-3 flex max-w-[38rem] flex-wrap gap-2.5"
            >
              {heroTypes.map((type) => (
                <li key={type}>
                  <Link
                    to={`/app/setup?type=${type}`}
                    onClick={() =>
                      trackEvent('landing_cta', { cta: `hero_type_${type}` })
                    }
                    className={typeChip}
                  >
                    {creatorLabels[type]}
                  </Link>
                </li>
              ))}
              <li>
                <Link
                  to="/app/setup"
                  onClick={() =>
                    trackEvent('landing_cta', { cta: 'hero_type_more' })
                  }
                  className={typeChip}
                >
                  Something else
                </Link>
              </li>
            </ul>
            <p className="mt-5 text-sm text-secondary">
              Free. No sign-up. Works on your phone.
            </p>
          </div>

          <figure className="min-w-0 rounded-xl border border-white/10 bg-surface p-5 shadow-panel sm:p-7">
            <figcaption className="text-sm text-secondary">
              Example idea for a travel creator
            </figcaption>
            <p className="mt-4 text-base font-medium leading-7 text-secondary">
              {exampleIdea.title}
            </p>
            <p className="mt-2 text-balance font-display text-[clamp(1.5rem,4.6vw,2.1rem)] font-semibold leading-[1.18] text-primary">
              “{exampleIdea.hook}”
            </p>
            <p className="mt-4 flex gap-2 text-sm leading-6 text-amber">
              <PencilLine
                size={15}
                aria-hidden="true"
                className="mt-1 shrink-0"
              />
              <span>
                <span className="font-semibold">You add:</span>{' '}
                {exampleIdea.youAdd}
              </span>
            </p>
            <div className="mt-6 border-t border-white/10 pt-5">
              <h3 className="text-sm font-semibold text-primary">
                Shots to film
              </h3>
              <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-base leading-7 text-secondary marker:text-muted">
                {exampleIdea.shots.map((shot) => (
                  <li key={shot}>{shot}</li>
                ))}
              </ol>
            </div>
          </figure>
        </section>

        <section className="border-t border-border">
          <div
            className={`${container} grid items-center gap-10 py-16 sm:py-24 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] lg:gap-14`}
          >
            <div className="min-w-0">
              <h2 className="text-balance font-display text-[clamp(2.1rem,6.4vw,4rem)] font-semibold leading-[0.98] tracking-[-0.03em]">
                Got a script? Don't lose them at{' '}
                <span className="text-amber">hello.</span>
              </h2>
              <p className="text-pretty mt-5 max-w-[34rem] text-base leading-7 text-secondary sm:text-lg sm:leading-8">
                Paste it and get 10 opening lines for Shorts, Reels and TikTok,
                each one checked against the first five seconds.
              </p>

              <form onSubmit={submitIdea} className="mt-7 max-w-[34rem]">
                <label htmlFor="hero-idea" className="sr-only">
                  Your video idea or script
                </label>
                <textarea
                  id="hero-idea"
                  rows={3}
                  value={idea}
                  maxLength={3000}
                  onChange={(event) => {
                    setIdea(event.target.value);
                    setIdeaError(null);
                  }}
                  placeholder="Paste your script or idea"
                  aria-invalid={ideaError ? true : undefined}
                  aria-describedby={ideaError ? 'hero-idea-error' : undefined}
                  className="block w-full resize-none rounded-lg border border-white/20 bg-surface px-4 py-3.5 text-base leading-7 text-primary outline-none transition-colors placeholder:text-muted focus:border-amber"
                />
                {ideaError ? (
                  <p
                    id="hero-idea-error"
                    role="alert"
                    className="mt-2 text-sm text-amber"
                  >
                    {ideaError}
                  </p>
                ) : null}
                <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
                  <button type="submit" className={primaryButton}>
                    <Scissors size={18} aria-hidden="true" />
                    Cut 10 hooks
                  </button>
                  <Link
                    to="/app/create?mode=roast"
                    onClick={() =>
                      trackEvent('landing_cta', { cta: 'hero_roast' })
                    }
                    className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold text-secondary transition-colors hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
                  >
                    <Flame size={16} className="text-red" aria-hidden="true" />
                    Roast a hook I already wrote
                  </Link>
                </div>
              </form>
            </div>

            <div className="min-w-0">
              <HookStrip />
            </div>
          </div>
        </section>

        <section id="how" className="border-t border-border">
          <div className={`${container} py-16 sm:py-24`}>
            <h2 className={`${sectionHeading} max-w-[18ch]`}>
              Three steps, then you hit record.
            </h2>
            <ol className="mt-10 grid gap-10 sm:mt-14 md:grid-cols-3 md:gap-8">
              {steps.map((step) => (
                <li key={step.verb} className="border-t-2 border-amber pt-5">
                  <h3 className="font-display text-2xl font-semibold tracking-[-0.01em] text-primary">
                    {step.verb}
                  </h3>
                  <p className="text-pretty mt-3 max-w-[38ch] text-base leading-7 text-secondary">
                    {step.body}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="border-t border-border">
          <div className={`${container} py-16 sm:py-24`}>
            <div className="max-w-[40rem]">
              <h2 className={sectionHeading}>
                Already wrote your hook? Put it on trial.
              </h2>
              <p className="text-pretty mt-4 text-base leading-7 text-secondary sm:text-lg sm:leading-8">
                Roast grades the line you have and says what to fix. Compare
                takes two openings, picks the stronger one and explains why.
              </p>
            </div>

            <div className="mt-10 grid gap-5 lg:grid-cols-2">
              <figure className="flex flex-col rounded-xl border border-white/10 bg-surface p-5 sm:p-7">
                <figcaption className="flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-2 font-display text-lg font-semibold text-primary">
                    <Flame size={18} className="text-red" aria-hidden="true" />
                    Roast
                  </span>
                  <span className="text-xs text-muted">Sample result</span>
                </figcaption>
                <div className="mt-5 flex items-start gap-4">
                  <p
                    className="grid h-16 w-16 shrink-0 place-items-center rounded-lg border-2 border-red font-display text-4xl font-bold leading-none text-red"
                    aria-label={`Grade ${roastSample.grade}`}
                  >
                    {roastSample.grade}
                  </p>
                  <blockquote className="font-display text-xl font-semibold leading-[1.2] text-primary">
                    “{roastSample.hook}”
                  </blockquote>
                </div>
                <ul className="mt-5 space-y-2 text-sm leading-6 text-secondary">
                  {roastSample.bullets.map((bullet) => (
                    <li key={bullet} className="flex gap-2.5">
                      <span
                        className="mt-[0.6em] h-1.5 w-1.5 shrink-0 rounded-full bg-red"
                        aria-hidden="true"
                      />
                      {bullet}
                    </li>
                  ))}
                </ul>
                <p className="mt-5 rounded-md bg-bg/60 px-4 py-3 text-sm leading-6 text-primary">
                  <span className="font-semibold text-amber">Biggest fix:</span>{' '}
                  {roastSample.biggestFix}
                </p>
                <Link
                  to="/app/create?mode=roast"
                  onClick={() => trackEvent('landing_cta', { cta: 'roast' })}
                  className="mt-auto inline-flex min-h-11 items-center gap-2 self-start pt-5 text-sm font-semibold text-amber underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
                >
                  Roast my hook
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </figure>

              <figure className="flex flex-col rounded-xl border border-white/10 bg-surface p-5 sm:p-7">
                <figcaption className="flex items-center justify-between gap-3">
                  <span className="font-display text-lg font-semibold text-primary">
                    Compare
                  </span>
                  <span className="text-xs text-muted">Sample result</span>
                </figcaption>
                <div className="mt-5 space-y-3">
                  {(['A', 'B'] as const).map((label) => {
                    const won = compareSample.winner === label;

                    return (
                      <div
                        key={label}
                        className={`rounded-lg border px-4 py-3.5 ${
                          won
                            ? 'border-cyan bg-cyan/10'
                            : 'border-white/10 text-secondary'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3 text-xs font-semibold">
                          <span className={won ? 'text-cyan' : 'text-muted'}>
                            Hook {label}
                          </span>
                          {won ? (
                            <span className="inline-flex items-center gap-1 text-cyan">
                              <Check size={14} aria-hidden="true" />
                              Winner · {compareSample.confidence}% confident
                            </span>
                          ) : null}
                        </div>
                        <p
                          className={`mt-1.5 font-display text-lg font-semibold leading-[1.25] ${won ? 'text-primary' : ''}`}
                        >
                          {label === 'A'
                            ? compareSample.hookA
                            : compareSample.hookB}
                        </p>
                      </div>
                    );
                  })}
                </div>
                <p className="mt-5 text-sm leading-6 text-secondary">
                  {compareSample.reason}
                </p>
                <Link
                  to="/app/create?mode=compare"
                  onClick={() => trackEvent('landing_cta', { cta: 'compare' })}
                  className="mt-auto inline-flex min-h-11 items-center gap-2 self-start pt-5 text-sm font-semibold text-amber underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
                >
                  Compare two hooks
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </figure>
            </div>
          </div>
        </section>

        <section className="on-amber bg-amber text-bg">
          <div className={`${container} py-16 sm:py-24`}>
            <h2 className="max-w-[16ch] text-balance font-display text-[clamp(2.1rem,5.6vw,4rem)] font-semibold leading-[1] tracking-[-0.025em]">
              Write hooks the way you actually talk.
            </h2>
            <p className="text-pretty mt-5 max-w-[36rem] text-base font-medium leading-7 sm:text-lg sm:leading-8">
              Pick English, Hinglish or Hindi. Same idea, same frameworks, in
              the language your audience scrolls in.
            </p>
            <dl className="mt-10 border-t border-bg/25">
              {languages.map((language) => (
                <div
                  key={language}
                  className="grid gap-1 border-b border-bg/25 py-5 sm:grid-cols-[9rem_1fr] sm:items-baseline sm:gap-6 sm:py-6"
                >
                  <dt className="text-sm font-semibold">
                    {languageLabels[language]}
                  </dt>
                  <dd
                    lang={language === 'English' ? 'en' : 'hi'}
                    className="font-display text-[clamp(1.3rem,3.4vw,2.1rem)] font-semibold leading-[1.2]"
                  >
                    {demoHooks[1].text[language]}
                  </dd>
                </div>
              ))}
            </dl>
            <Link
              to="/app/create?lang=Hinglish"
              onClick={() => trackEvent('landing_cta', { cta: 'hinglish' })}
              className="mt-9 inline-flex min-h-12 items-center gap-2 rounded-lg bg-bg px-6 text-base font-semibold text-amber transition hover:bg-bg/85 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bg"
            >
              Try it in Hinglish
              <ArrowRight size={18} aria-hidden="true" />
            </Link>
          </div>
        </section>

        <section>
          <div
            className={`${container} grid gap-10 py-16 sm:py-24 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-16`}
          >
            <div className="lg:sticky lg:top-28 lg:self-start">
              <h2 className={sectionHeading}>From the idea to what worked.</h2>
              <p className="text-pretty mt-4 max-w-[30rem] text-base leading-7 text-secondary sm:text-lg sm:leading-8">
                A list of hooks is easy to get. HookLab stays with the video:
                what to film, how to open it, and whether it was worth it.
              </p>
            </div>
            <dl className="border-t border-border">
              {included.map((item) => (
                <div
                  key={item.term}
                  className="grid gap-1 border-b border-border py-5 sm:grid-cols-[13rem_1fr] sm:gap-6"
                >
                  <dt className="font-display text-lg font-semibold text-primary">
                    {item.term}
                  </dt>
                  <dd className="text-base leading-7 text-secondary">
                    {item.detail}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section id="pricing" className="border-t border-border">
          <div className={`${container} py-16 sm:py-24`}>
            <h2 className={`${sectionHeading} max-w-[20ch]`}>
              Free to use. Pro when you post every day.
            </h2>
            <div className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
              <div className="rounded-xl border-2 border-amber bg-surface p-6 sm:p-8">
                <div className="flex items-baseline justify-between gap-4">
                  <h3 className="font-display text-2xl font-semibold">Free</h3>
                  <p className="text-sm text-secondary">No account, no card</p>
                </div>
                <ul className="mt-6 space-y-3 text-base leading-7 text-secondary">
                  {[
                    `${free.ideas} sets of 6 video ideas a day`,
                    `${free.generate} cuts a day, 10 hooks in each`,
                    `${free.ask} questions a day`,
                    `${free.rewrite} rewrites and ${free.expand} script outlines a day`,
                    'Roast, Compare, results and exports',
                    'English, Hinglish and Hindi',
                  ].map((line) => (
                    <li key={line} className="flex gap-3">
                      <Check
                        size={18}
                        className="mt-1 shrink-0 text-amber"
                        aria-hidden="true"
                      />
                      {line}
                    </li>
                  ))}
                </ul>
                <Link
                  to="/app"
                  onClick={() =>
                    trackEvent('landing_cta', { cta: 'pricing_free' })
                  }
                  className={`${primaryButton} mt-8 w-full sm:w-auto`}
                >
                  Start free
                </Link>
              </div>

              <div className="flex flex-col rounded-xl border border-white/10 p-6 sm:p-8">
                <div className="flex items-baseline justify-between gap-4">
                  <h3 className="font-display text-2xl font-semibold">Pro</h3>
                  <p className="text-sm text-secondary">
                    {site.proPrice || 'Coming soon'}
                  </p>
                </div>
                <ul className="mb-8 mt-6 space-y-3 text-base leading-7 text-secondary">
                  {proPoints.map((line) => (
                    <li key={line} className="flex gap-3">
                      <Check
                        size={18}
                        className="mt-1 shrink-0 text-cyan"
                        aria-hidden="true"
                      />
                      {line}
                    </li>
                  ))}
                </ul>
                <div className="mt-auto">
                  <ProOffer source="pricing" />
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="faq" className="border-t border-border">
          <div
            className={`${container} grid gap-8 py-16 sm:py-24 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-16`}
          >
            <h2 className={sectionHeading}>Questions creators ask first.</h2>
            <div className="border-t border-border">
              {faqs.map((faq) => (
                <details
                  key={faq.question}
                  className="group border-b border-border"
                >
                  <summary className="flex min-h-14 items-center justify-between gap-4 py-4 font-display text-lg font-semibold text-primary transition-colors hover:text-amber focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber">
                    {faq.question}
                    <ChevronDown
                      size={20}
                      aria-hidden="true"
                      className="shrink-0 text-muted transition-transform duration-200 group-open:rotate-180"
                    />
                  </summary>
                  <p className="text-pretty max-w-[62ch] pb-5 text-base leading-7 text-secondary">
                    {faq.answer}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="border-t border-border">
          <div className={`${container} py-20 text-center sm:py-28`}>
            <h2 className="mx-auto max-w-[17ch] text-balance font-display text-[clamp(2.2rem,6.4vw,4.4rem)] font-semibold leading-[0.98] tracking-[-0.03em]">
              Your next video starts with one line.
            </h2>
            <Link
              to="/app"
              onClick={() => trackEvent('landing_cta', { cta: 'closing' })}
              className={`${primaryButton} mt-9`}
            >
              Get my first ideas
              <ArrowRight size={18} aria-hidden="true" />
            </Link>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
