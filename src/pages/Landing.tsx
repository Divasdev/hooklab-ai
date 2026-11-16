import { ArrowRight, Check, ChevronDown, Flame, Scissors } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';

import { HookStrip } from '../components/landing/HookStrip';
import { ProOffer } from '../components/ProOffer';
import { SiteFooter } from '../components/SiteFooter';
import { site } from '../config/site';
import {
  compareSample,
  demoHooks,
  faqs,
  languageLabels,
  roastSample,
} from '../data/landingDemo';
import { usePageMeta } from '../hooks/usePageMeta';
import { languages } from '../types/hooks';
import { planLimits } from '../types/plans';
import { trackEvent } from '../utils/analytics';
import { readDraft, writeDraft } from '../utils/draft';
import { parseSharedHook } from '../utils/shareLink';

const minIdeaLength = 20;
const free = planLimits.free;
const pro = planLimits.pro;

const primaryButton =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-amber px-6 font-display text-base font-semibold text-bg transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber';
const sectionHeading =
  'text-balance font-display text-[clamp(1.9rem,4.4vw,3.1rem)] font-semibold leading-[1.04] tracking-[-0.02em] text-primary';
const container = 'mx-auto w-full max-w-[1200px] px-5 sm:px-8';

const steps = [
  {
    verb: 'Paste',
    body: 'Drop in a rough idea or a full script and pick the platform. That is the whole setup.',
  },
  {
    verb: 'Pick',
    body: 'Ten openings come back, one per hook framework, with the strongest marked. Rewrite any of them shorter, clearer or bolder.',
  },
  {
    verb: 'Say it',
    body: 'A teleprompter times you reading the line aloud, so you know it fits before you film.',
  },
];

const included = [
  {
    term: 'On-screen text',
    detail: 'The caption overlay for the first second, already written.',
  },
  {
    term: 'First shot',
    detail: 'What the camera should be looking at when the line starts.',
  },
  {
    term: 'Speaking time',
    detail:
      'An estimate of how long the line takes to say, checked against your 5 or 8 second window.',
  },
  {
    term: 'Practice timer',
    detail: 'Read it aloud against a countdown before you record.',
  },
  {
    term: 'Four scores, explained',
    detail:
      'Curiosity, clarity, scroll-stop and platform fit. They are AI estimates, not view predictions.',
  },
  {
    term: 'Save, share, export',
    detail:
      'Keep hooks in a library on your device, share a link that previews as an image, or export to CSV.',
  },
];

export default function Landing() {
  const location = useLocation();
  const navigate = useNavigate();
  const [idea, setIdea] = useState('');
  const [ideaError, setIdeaError] = useState<string | null>(null);

  usePageMeta(
    'HookLab.AI – Free AI Hook Generator for Shorts, Reels & TikTok',
    '/',
  );

  useEffect(() => {
    if (!location.hash) return;
    document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }, [location.hash]);

  // Shared hooks used to open at /?h=…; the tool now lives at /app.
  if (parseSharedHook(location.search)) {
    return <Navigate to={`/app${location.search}`} replace />;
  }

  const openApp = (cta: string, to = '/app'): void => {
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
    openApp('hero_idea', '/app?run=1');
  };

  return (
    <div className="min-h-screen bg-bg text-primary">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-amber focus:px-4 focus:py-2 focus:text-bg"
      >
        Skip to content
      </a>

      <header className="sticky top-0 z-40 border-b border-border bg-bg">
        <div className={`${container} flex h-16 items-center justify-between`}>
          <Link
            to="/"
            className="font-mono text-xs font-medium uppercase tracking-[0.22em] text-amber focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber"
          >
            HookLab.AI
          </Link>
          <nav aria-label="Main" className="flex items-center gap-1 sm:gap-2">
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
            <Link
              to="/app"
              onClick={() => trackEvent('landing_cta', { cta: 'nav' })}
              className="ml-1 inline-flex min-h-11 items-center gap-2 rounded-lg border border-amber/70 px-4 text-sm font-semibold text-amber transition hover:bg-amber hover:text-bg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
            >
              Open the app
            </Link>
          </nav>
        </div>
      </header>

      <main id="main">
        <section
          className={`${container} grid items-center gap-10 pb-16 pt-10 sm:pt-14 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] lg:gap-14 lg:pb-24 lg:pt-20`}
        >
          <div className="min-w-0">
            <h1 className="text-balance font-display text-[clamp(2.75rem,9.5vw,5.25rem)] font-semibold leading-[0.95] tracking-[-0.03em]">
              Don't lose them at <span className="text-amber">hello.</span>
            </h1>
            <p className="text-pretty mt-5 max-w-[34rem] text-base leading-7 text-secondary sm:text-lg sm:leading-8">
              Paste your video idea and get 10 opening lines for Shorts, Reels
              and TikTok, each one checked against the first five seconds. In
              English, Hinglish or Hindi.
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
                placeholder="What's your next video about?"
                aria-invalid={ideaError ? true : undefined}
                aria-describedby={ideaError ? 'hero-idea-error' : undefined}
                className="block w-full resize-none rounded-lg border border-white/20 bg-surface px-4 py-3.5 font-mono text-sm leading-6 text-primary outline-none transition-colors placeholder:text-muted focus:border-amber"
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
                  to="/app?mode=roast"
                  onClick={() =>
                    trackEvent('landing_cta', { cta: 'hero_roast' })
                  }
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold text-secondary transition-colors hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
                >
                  <Flame size={16} className="text-red" aria-hidden="true" />
                  Roast a hook I already wrote
                </Link>
              </div>
              <p className="mt-4 text-sm text-muted">
                Free. No sign-up. {free.generate} cuts a day.
              </p>
            </form>
          </div>

          <div className="min-w-0">
            <HookStrip />
          </div>
        </section>

        <section id="how" className="border-t border-border">
          <div className={`${container} py-16 sm:py-24`}>
            <h2 className={`${sectionHeading} max-w-[18ch]`}>
              Three moves, then you hit record.
            </h2>
            <ol className="mt-10 grid gap-10 sm:mt-14 md:grid-cols-3 md:gap-8">
              {steps.map((step) => (
                <li key={step.verb} className="border-t-2 border-amber pt-5">
                  <h3 className="font-display text-3xl font-semibold tracking-[-0.01em] text-primary">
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
                  to="/app?mode=roast"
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
                  to="/app?mode=compare"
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
              to="/app?lang=Hinglish"
              onClick={() => trackEvent('landing_cta', { cta: 'hinglish' })}
              className="mt-9 inline-flex min-h-12 items-center gap-2 rounded-lg bg-bg px-6 font-display text-base font-semibold text-amber transition hover:bg-bg/85 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bg"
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
              <h2 className={sectionHeading}>
                Every hook comes with its first frame.
              </h2>
              <p className="text-pretty mt-4 max-w-[30rem] text-base leading-7 text-secondary sm:text-lg sm:leading-8">
                A line on its own is half an opening. Each result tells you what
                to put on screen and what to point the camera at.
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
            <div className="mt-10 grid gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
              <div className="rounded-xl border-2 border-amber bg-surface p-6 sm:p-8">
                <div className="flex items-baseline justify-between gap-4">
                  <h3 className="font-display text-2xl font-semibold">Free</h3>
                  <p className="text-sm text-secondary">No account, no card</p>
                </div>
                <ul className="mt-6 space-y-3 text-base leading-7 text-secondary">
                  {[
                    `${free.generate} cuts a day, 10 hooks in each`,
                    `${free.rewrite} rewrites and ${free.expand} script outlines a day`,
                    'Generate, Roast and Compare',
                    'English, Hinglish and Hindi',
                    'Saved library, history and exports on your device',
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
                  <Scissors size={18} aria-hidden="true" />
                  Start cutting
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
                  {[
                    `${pro.generate} cuts a day`,
                    `${pro.rewrite} rewrites and ${pro.expand} script outlines a day`,
                    'One key that works on every device you use',
                  ].map((line) => (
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
              <Scissors size={18} aria-hidden="true" />
              Cut my first 10 hooks
            </Link>
            <p className="mt-4 text-sm text-muted">
              Free. No sign-up. Works on your phone.
            </p>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
