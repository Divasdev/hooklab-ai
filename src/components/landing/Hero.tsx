import { Pause, PencilLine, Play } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';

import { creatorLabels, creatorNouns } from '../../data/creators';
import { heroIdeas, type HeroIdea } from '../../data/heroIdeas';
import type { CreatorType } from '../../types/creator';
import { trackEvent } from '../../utils/analytics';

const typeChip =
  'relative inline-flex min-h-12 items-center overflow-hidden rounded-full border px-4 text-base transition-colors duration-200 hover:border-amber hover:text-amber focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber';
const restingChip = 'border-white/20 text-primary';

/** Moving the mouse across the buttons shouldn't flick through every idea. */
const hoverDelayMs = 90;
const wordMs = 60;

/** When something arrives, in milliseconds after its sequence begins. */
const at = (ms: number): CSSProperties =>
  ({ '--at': `${ms}ms` }) as CSSProperties;

const exampleFor = (type: CreatorType): string => {
  const noun = creatorNouns[type];
  return `Example idea for ${/^[aeiou]/.test(noun) ? 'an' : 'a'} ${noun}`;
};

function Words({ text, from }: { text: string; from: number }) {
  return text.split(' ').map((word, index) => (
    <span key={index}>
      <span className="hero-word" style={at(from + index * wordMs)}>
        {word}
      </span>{' '}
    </span>
  ));
}

/** The idea in the order a creator would work it out: line, detail, shots. */
function IdeaPanel({
  type,
  idea,
  state,
  first,
}: HeroIdea & { state: 'active' | 'leaving' | 'idle'; first: boolean }) {
  // The first idea waits for the headline.
  const start = first ? 420 : 90;
  const spoken = start + 120 + idea.hook.split(' ').length * wordMs;

  return (
    <div
      className="hero-panel"
      data-state={state}
      style={first ? undefined : ({ '--hero-elapsed': '0ms' } as CSSProperties)}
    >
      <p className="hero-item pr-12 text-sm text-secondary" style={at(start)}>
        {exampleFor(type)}
      </p>
      <p
        className="hero-item mt-4 text-base font-medium leading-7 text-secondary"
        style={at(start + 50)}
      >
        {idea.title}
      </p>
      <p className="mt-2 text-balance font-display text-[clamp(1.5rem,4.6vw,2.1rem)] font-semibold leading-[1.18] text-primary">
        <Words text={`“${idea.hook}”`} from={start + 120} />
      </p>
      <p className="mt-4 flex gap-2 text-sm leading-6 text-amber">
        <PencilLine
          size={15}
          aria-hidden="true"
          className="hero-pencil mt-1 shrink-0"
          style={at(spoken + 40)}
        />
        <span className="hero-written" style={at(spoken + 80)}>
          <span className="font-semibold">You add:</span> {idea.youAdd}
        </span>
      </p>
      <div
        className="hero-line mt-6 h-px bg-white/10"
        style={at(spoken + 260)}
      />
      <p
        className="hero-item mt-5 text-sm font-semibold text-primary"
        style={at(spoken + 320)}
      >
        Shots to film
      </p>
      <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-base leading-7 text-secondary marker:text-muted">
        {idea.shots.map((shot, index) => (
          <li
            key={shot}
            className="hero-item"
            style={at(spoken + 400 + index * 90)}
          >
            {shot}
          </li>
        ))}
      </ol>
    </div>
  );
}

/**
 * The answer on the left becomes the idea on the right. The button of the idea
 * on show fills up as the clock for the next one, so the movement also explains
 * what the buttons do. With reduced motion nothing runs by itself; pointing at
 * or tabbing to a button still swaps the idea.
 */
export function Hero({ className }: { className: string }) {
  const [shown, setShown] = useState<{
    type: CreatorType;
    previous: CreatorType | null;
    /** Counts the swaps, so each idea builds again from the start. */
    run: number;
  }>({ type: heroIdeas[0].type, previous: null, run: 0 });
  const [playing, setPlaying] = useState(true);
  const [pointing, setPointing] = useState(false);
  const [choosing, setChoosing] = useState(false);
  /** Null until measured, so the card also builds without JavaScript. */
  const [inView, setInView] = useState<boolean | null>(null);
  const cardRef = useRef<HTMLElement>(null);
  const hoverTimer = useRef<number>();

  useEffect(() => {
    const card = cardRef.current;
    if (!card) return;
    const observer = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting),
      { threshold: 0.15 },
    );
    observer.observe(card);
    return () => {
      observer.disconnect();
      window.clearTimeout(hoverTimer.current);
      // Set in main.tsx for the first visit only.
      document.documentElement.style.removeProperty('--hero-elapsed');
    };
  }, []);

  const show = (type: CreatorType): void =>
    setShown((current) =>
      current.type === type
        ? current
        : { type, previous: current.type, run: current.run + 1 },
    );
  const showNext = (): void => {
    const index = heroIdeas.findIndex(({ type }) => type === shown.type);
    show(heroIdeas[(index + 1) % heroIdeas.length].type);
  };
  const running = playing && inView && !pointing && !choosing;

  return (
    <section className={className}>
      <div className="min-w-0">
        <h1 className="text-balance font-display text-[clamp(2.75rem,9.5vw,5.25rem)] font-semibold leading-[0.95] tracking-[-0.03em]">
          <Words text="Know what to film" from={0} />
          <span className="hero-word hero-today text-amber" style={at(360)}>
            today.
          </span>
        </h1>
        <p
          className="hero-item text-pretty mt-5 max-w-[34rem] text-base leading-7 text-secondary sm:text-lg sm:leading-8"
          style={at(160)}
        >
          Your AI-powered content workspace. It learns what you make, then gives
          you video ideas that fit, each with a first line and a shot list. In
          English, Hinglish or Hindi.
        </p>
        <h2
          id="hero-types"
          className="hero-item mt-8 text-base font-semibold text-primary"
          style={at(200)}
        >
          What kind of videos do you make?
        </h2>
        <ul
          aria-labelledby="hero-types"
          className="mt-3 flex max-w-[38rem] flex-wrap gap-2.5"
          onPointerLeave={() => {
            window.clearTimeout(hoverTimer.current);
            setPointing(false);
          }}
          onFocus={() => setChoosing(true)}
          onBlur={() => setChoosing(false)}
        >
          {heroIdeas.map(({ type }, index) => {
            const current = inView && shown.type === type;
            return (
              <li key={type} className="hero-item" style={at(230 + index * 20)}>
                <Link
                  to={`/app/setup?type=${type}`}
                  onClick={() =>
                    trackEvent('landing_cta', { cta: `hero_type_${type}` })
                  }
                  onPointerEnter={(event) => {
                    // A finger is already on its way to opening the link.
                    if (event.pointerType !== 'mouse') return;
                    setPointing(true);
                    window.clearTimeout(hoverTimer.current);
                    hoverTimer.current = window.setTimeout(
                      () => show(type),
                      hoverDelayMs,
                    );
                  }}
                  onFocus={() => show(type)}
                  className={`${typeChip} ${
                    current ? 'border-amber text-amber' : restingChip
                  }`}
                >
                  {current ? (
                    <span
                      key={shown.run}
                      aria-hidden="true"
                      className="hero-clock absolute inset-0 origin-left bg-amber/15"
                      style={{
                        animationPlayState: running ? 'running' : 'paused',
                      }}
                      onAnimationEnd={showNext}
                    />
                  ) : null}
                  <span className="relative">{creatorLabels[type]}</span>
                </Link>
              </li>
            );
          })}
          <li className="hero-item" style={at(230 + heroIdeas.length * 20)}>
            <Link
              to="/app/setup"
              onClick={() =>
                trackEvent('landing_cta', { cta: 'hero_type_more' })
              }
              className={`${typeChip} ${restingChip}`}
            >
              Something else
            </Link>
          </li>
        </ul>
        <p className="hero-item mt-5 text-sm text-secondary" style={at(440)}>
          Free. No sign-up needed. Works on your phone.
        </p>
      </div>

      <figure
        ref={cardRef}
        // On a phone the card starts below the screen; its first idea waits.
        data-waiting={inView === false && shown.run === 0 ? '' : undefined}
        aria-label={exampleFor(shown.type)}
        className="relative min-w-0 rounded-xl border border-white/10 bg-surface p-5 shadow-panel sm:p-7"
        onPointerEnter={(event) => setPointing(event.pointerType === 'mouse')}
        onPointerLeave={() => setPointing(false)}
      >
        {/* All ideas share one grid cell: the longest sets the height, so the
            page never jumps when they change. */}
        <div className="grid">
          {heroIdeas.map(({ type, idea }) => {
            const state =
              type === shown.type
                ? 'active'
                : type === shown.previous
                  ? 'leaving'
                  : 'idle';
            const run = state === 'leaving' ? shown.run - 1 : shown.run;
            return (
              <IdeaPanel
                key={state === 'idle' ? type : `${type}-${run}`}
                type={type}
                idea={idea}
                state={state}
                first={run === 0}
              />
            );
          })}
        </div>
        <button
          type="button"
          onClick={() => setPlaying((current) => !current)}
          aria-label={playing ? 'Pause the examples' : 'Play the examples'}
          className="absolute right-3 top-3 grid h-11 w-11 place-items-center rounded-full text-muted transition-colors hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-amber motion-reduce:hidden sm:right-5 sm:top-4"
        >
          {playing ? (
            <Pause size={15} aria-hidden="true" />
          ) : (
            <Play size={15} aria-hidden="true" />
          )}
        </button>
      </figure>
    </section>
  );
}
