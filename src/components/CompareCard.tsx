import { Trophy } from 'lucide-react';
import { useId, type ReactNode } from 'react';

import type { CompareHooksResponse, HookWindow } from '../types/hooks';
import { estimateSpeakSeconds, speakFit } from '../utils/speakTime';

export type ComparedLine = 'A' | 'B' | 'improved';

interface CompareCardProps {
  compare: CompareHooksResponse;
  hookA: string;
  hookB: string;
  hookWindow: HookWindow;
  /** The buttons under one of the lines. */
  actions: (line: ComparedLine) => ReactNode;
}

const SpeakTime = ({
  text,
  hookWindow,
}: {
  text: string;
  hookWindow: number;
}) => {
  const seconds = estimateSpeakSeconds(text);
  const over = speakFit(seconds, hookWindow) === 'over';
  return (
    <p
      className={`mt-2 text-sm tabular-nums ${over ? 'text-red' : 'text-secondary'}`}
    >
      About {seconds} s to say,{' '}
      {over ? `too long for ${hookWindow} s` : `fits ${hookWindow} s`}
    </p>
  );
};

/** Both hooks next to each other, then why one won and a line made of both. */
export function CompareCard({
  compare,
  hookA,
  hookB,
  hookWindow,
  actions,
}: CompareCardProps) {
  const id = useId();
  const reasons = [
    ['Clarity', compare.analysis.clarity],
    ['Curiosity', compare.analysis.curiosity],
    ['Emotion', compare.analysis.emotion],
    ['Retention', compare.analysis.retention],
  ] as const;

  return (
    <div className="space-y-6">
      <div>
        <h3 className="flex items-center gap-2 font-display text-xl font-semibold text-primary">
          <Trophy size={20} aria-hidden="true" className="text-cyan" />
          Winner: Hook {compare.winner}
        </h3>
        <p className="mt-2 max-w-[70ch] leading-7 text-secondary">
          {compare.summary}
        </p>
        <p className="mt-1 text-sm text-secondary">
          The AI is {compare.confidence}% sure. It judges the words, not how
          many people will watch.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {(['A', 'B'] as const).map((side) => {
          const text = side === 'A' ? hookA : hookB;
          const won = compare.winner === side;
          return (
            <article
              key={side}
              aria-labelledby={`${id}-${side}`}
              className={`rounded-xl border bg-surface p-4 sm:p-5 ${won ? 'border-cyan/50' : 'border-white/10'}`}
            >
              <h4
                id={`${id}-${side}`}
                className={`text-sm font-semibold ${won ? 'text-cyan' : 'text-secondary'}`}
              >
                Hook {side}
                {won ? ', the winner' : ''}
              </h4>
              <p className="mt-2 break-words font-display text-lg font-semibold leading-7 text-primary">
                {text}
              </p>
              <SpeakTime text={text} hookWindow={hookWindow} />
              {actions(side)}
            </article>
          );
        })}
      </div>

      <section aria-labelledby={`${id}-reasons`}>
        <h3
          id={`${id}-reasons`}
          className="font-display text-lg font-semibold text-primary"
        >
          Where each one is stronger
        </h3>
        <dl className="mt-2 divide-y divide-white/10 border-y border-white/10">
          {reasons.map(([name, { winner, reason }]) => (
            <div
              key={name}
              className="grid gap-x-6 gap-y-1 py-3 sm:grid-cols-[11rem_1fr]"
            >
              <dt className="font-medium text-primary">
                {name}:{' '}
                <span
                  className={
                    winner === compare.winner ? 'text-cyan' : 'text-secondary'
                  }
                >
                  Hook {winner}
                </span>
              </dt>
              <dd className="max-w-[65ch] text-sm leading-6 text-secondary">
                {reason}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <article
        aria-labelledby={`${id}-improved`}
        className="rounded-xl border border-white/10 bg-surface p-4 sm:p-5"
      >
        <h3
          id={`${id}-improved`}
          className="text-sm font-semibold text-secondary"
        >
          A line that takes the best of both
        </h3>
        <p className="mt-2 break-words font-display text-xl font-semibold leading-8 text-primary">
          {compare.improvedHook}
        </p>
        <SpeakTime text={compare.improvedHook} hookWindow={hookWindow} />
        {actions('improved')}
      </article>
    </div>
  );
}
