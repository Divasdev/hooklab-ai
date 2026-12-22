import { Clapperboard, Pause, Play, Scissors, Timer, Type } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

import { demoHooks, demoIdea, languageLabels } from '../../data/landingDemo';
import { languages, type HookLanguage } from '../../types/hooks';
import { estimateSpeakSeconds, speakFit } from '../../utils/speakTime';

const windowSeconds = 5;
const holdSeconds = 1.8;
const tickMs = 80;

const titleCase = (value: string): string =>
  value.charAt(0) + value.slice(1).toLowerCase();

/**
 * The home page's demo: a sample hook "spoken" across a five-second strip, so
 * a visitor sees the product's idea (does the line fit the window?) before
 * using it. Everything here is sample content; no request is made.
 */
export function HookStrip() {
  const [language, setLanguage] = useState<HookLanguage>('English');
  const [index, setIndex] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [reducedMotion] = useState(
    // Also rendered at build time, where there is no window.
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  // Once the visitor picks a hook themselves, stop moving on without them.
  const autoAdvance = useRef(true);
  const visible = useRef(true);
  const rootRef = useRef<HTMLDivElement>(null);

  const hook = demoHooks[index];
  const text = hook.text[language];
  const words = useMemo(() => text.split(/\s+/), [text]);
  const speakSeconds = estimateSpeakSeconds(text);
  const fit = speakFit(speakSeconds, windowSeconds);

  useEffect(() => {
    const element = rootRef.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => {
      visible.current = entry.isIntersecting;
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (reducedMotion || !playing) return;

    const timer = window.setInterval(() => {
      if (!visible.current || document.hidden) return;

      setElapsed((current) => {
        const next = current + tickMs / 1000;
        if (next < windowSeconds + holdSeconds) return next;
        if (autoAdvance.current) {
          setIndex((currentIndex) => (currentIndex + 1) % demoHooks.length);
        }
        return 0;
      });
    }, tickMs);

    return () => window.clearInterval(timer);
  }, [playing, reducedMotion]);

  const shownElapsed = reducedMotion ? windowSeconds : elapsed;
  const playhead = Math.min(shownElapsed, windowSeconds) / windowSeconds;
  const litWords = Math.min(
    words.length,
    Math.floor((shownElapsed / speakSeconds) * words.length + 0.001),
  );

  const choose = (nextIndex: number): void => {
    autoAdvance.current = false;
    setIndex(nextIndex);
    setElapsed(0);
  };

  return (
    <div
      ref={rootRef}
      className="rounded-xl border border-white/10 bg-surface shadow-panel"
    >
      <div className="px-4 pt-4 sm:px-6 sm:pt-5">
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs font-medium text-muted">Example output</p>
          <div
            role="group"
            aria-label="Example language"
            className="flex rounded-full border border-white/10 p-0.5"
          >
            {languages.map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={value === language}
                onClick={() => {
                  setLanguage(value);
                  setElapsed(0);
                }}
                className={`min-h-9 rounded-full px-3 text-xs font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber ${
                  value === language
                    ? 'bg-primary text-bg'
                    : 'text-secondary hover:text-primary'
                }`}
              >
                {languageLabels[value]}
              </button>
            ))}
          </div>
        </div>
        <p className="mt-3 font-mono text-[13px] leading-6 text-secondary">
          {demoIdea}
        </p>
      </div>

      <div
        className="mt-4 flex items-center gap-3 px-4 text-amber sm:px-6"
        aria-hidden="true"
      >
        <Scissors size={15} className="shrink-0 -scale-x-100" />
        <span className="h-px flex-1 border-t border-dashed border-amber/50" />
      </div>

      <div className="px-4 pb-4 pt-4 sm:px-6 sm:pb-6">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-amber">
            {hook.framework}
          </p>
          <p
            className={`inline-flex items-center gap-1 font-mono text-[11px] ${
              fit === 'fits'
                ? 'text-cyan'
                : fit === 'tight'
                  ? 'text-amber'
                  : 'text-red'
            }`}
          >
            <Timer size={12} aria-hidden="true" />≈{speakSeconds}s ·{' '}
            {fit === 'fits' ? 'fits' : fit === 'tight' ? 'tight for' : 'over'}{' '}
            {windowSeconds}s
          </p>
        </div>

        {/* The tallest sample sets the height so switching never shifts the page. */}
        <p
          lang={language === 'English' ? 'en' : 'hi'}
          className="relative mt-3 min-h-[3.54em] font-display text-[clamp(1.35rem,4.6vw,1.9rem)] font-semibold leading-[1.18] sm:min-h-[2.36em]"
        >
          <span className="sr-only">{text}</span>
          {words.map((word, wordIndex) => (
            <span
              key={`${index}-${language}-${wordIndex}`}
              aria-hidden="true"
              className={`transition-colors duration-200 ${
                wordIndex < litWords ? 'text-primary' : 'text-primary/25'
              }`}
            >
              {word}{' '}
            </span>
          ))}
        </p>

        <div className="mt-4" aria-hidden="true">
          <div className="strip-ticks relative h-7 overflow-hidden rounded-[3px] border border-border bg-bg/50">
            <div
              className="absolute inset-y-0 left-0 bg-cyan/20"
              style={{
                width: `${Math.min(speakSeconds / windowSeconds, 1) * 100}%`,
              }}
            />
            <div
              className="absolute inset-y-0 left-0 w-full"
              style={{
                transform: `translateX(${playhead * 100}%)`,
                transition:
                  shownElapsed === 0 ? 'none' : `transform ${tickMs}ms linear`,
              }}
            >
              <span className="absolute inset-y-0 -left-px w-0.5 bg-amber" />
            </div>
          </div>
          <div className="mt-1.5 flex justify-between font-mono text-[10px] text-muted">
            <span>0:00</span>
            <span>0:01</span>
            <span>0:02</span>
            <span>0:03</span>
            <span>0:04</span>
            <span>0:05</span>
          </div>
        </div>

        <dl className="mt-4 space-y-1.5 text-sm leading-5">
          <div className="flex gap-2.5">
            <dt className="shrink-0 pt-0.5 text-cyan">
              <Type size={14} aria-hidden="true" />
              <span className="sr-only">On-screen text</span>
            </dt>
            <dd className="font-semibold text-primary">
              {hook.onScreen[language]}
            </dd>
          </div>
          <div className="flex gap-2.5">
            <dt className="shrink-0 pt-0.5 text-cyan">
              <Clapperboard size={14} aria-hidden="true" />
              <span className="sr-only">First shot</span>
            </dt>
            <dd className="text-secondary">{hook.visual[language]}</dd>
          </div>
        </dl>

        <div className="mt-5 flex items-center gap-2">
          <div
            role="group"
            aria-label="Hook framework"
            className="no-scrollbar -mx-1 flex flex-1 gap-1.5 overflow-x-auto px-1 py-1"
          >
            {demoHooks.map((item, itemIndex) => (
              <button
                key={item.framework}
                type="button"
                aria-pressed={itemIndex === index}
                onClick={() => choose(itemIndex)}
                className={`min-h-9 shrink-0 rounded-full border px-3 text-xs transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-amber ${
                  itemIndex === index
                    ? 'border-amber bg-amber/15 font-semibold text-amber'
                    : 'border-white/10 text-secondary hover:border-white/25 hover:text-primary'
                }`}
              >
                {titleCase(item.framework)}
              </button>
            ))}
          </div>
          {reducedMotion ? null : (
            <button
              type="button"
              onClick={() => setPlaying((current) => !current)}
              aria-label={playing ? 'Pause the example' : 'Play the example'}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-white/10 text-muted transition-colors hover:border-white/25 hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
            >
              {playing ? (
                <Pause size={14} aria-hidden="true" />
              ) : (
                <Play size={14} aria-hidden="true" />
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
