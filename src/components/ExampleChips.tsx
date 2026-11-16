import type { ReactNode } from 'react';

import type { Mode } from '../types/hooks';

interface ExampleChipsProps {
  mode: Mode;
  onLoadScript: (script: string) => void;
  onLoadCompare: (hookA: string, hookB: string) => void;
  /** Extra controls shown at the end of the row, such as the templates button. */
  children?: ReactNode;
}

const generateExamples = [
  {
    label: 'Fitness transformation',
    script:
      'I trained for 90 days straight and this is what happened to my body and mind.',
  },
  {
    label: 'Business tip',
    script:
      'Stop cold emailing people about your product. Start solving their biggest problem first.',
  },
  {
    label: 'Personal story',
    script:
      'I quit my corporate job with no backup plan and it was the scariest decision I ever made.',
  },
];

const roastExamples = [
  {
    label: 'A generic hook',
    script: 'In this video I will share my top tips for productivity.',
  },
  {
    label: "A hook that starts with 'I'",
    script: "I've been doing this for 5 years and here's what I learned.",
  },
];

const compareExamples = [
  {
    label: 'Story open vs. bold claim',
    hookA: 'It started with a single cold email at 2 AM on a Tuesday.',
    hookB: 'Cold email is dead. Here is what replaced it.',
  },
];

export function ExampleChips({
  mode,
  onLoadScript,
  onLoadCompare,
  children,
}: ExampleChipsProps) {
  const chips =
    mode === 'compare'
      ? compareExamples
      : mode === 'roast'
        ? roastExamples
        : generateExamples;

  return (
    // One swipeable row on phones keeps the main button above the fold.
    <div className="no-scrollbar -mx-4 flex items-center gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
      <span className="shrink-0 text-xs text-muted">Try:</span>
      {chips.map((chip) => (
        <button
          key={chip.label}
          type="button"
          onClick={() => {
            if (mode === 'compare' && 'hookA' in chip && 'hookB' in chip) {
              onLoadCompare(chip.hookA, chip.hookB);
            } else if ('script' in chip) {
              onLoadScript(chip.script);
            }
          }}
          className="min-h-11 shrink-0 rounded-full border border-white/10 px-3 text-xs text-secondary transition hover:border-amber/50 hover:text-amber active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
        >
          {chip.label}
        </button>
      ))}
      {children}
    </div>
  );
}
