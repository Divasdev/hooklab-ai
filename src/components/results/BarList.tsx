import { useState, type ReactNode } from 'react';

export interface Bar {
  label: string;
  /** Under the label: how many videos it rests on. */
  note: string;
  value: number;
  /** One number, at the end of the bar. */
  shown: string;
  /** What hovering adds. The table has it too. */
  detail: string;
  /** Opened by pressing the bar. */
  content: ReactNode;
}

interface BarListProps {
  bars: Bar[];
  reference: { value: number; label: string } | null;
}

/** Where the bars start, and the room kept free for the numbers. */
const plot = 'left-[8.25rem] right-[4.5rem]';

/**
 * Bars from one baseline in one colour, since they are one series. The colour is
 * the app's cyan, a step darker and stronger so it reads as a mark on both dark
 * themes; text stays in the text colours.
 */
export function BarList({ bars, reference }: BarListProps) {
  const [open, setOpen] = useState<string | null>(null);
  const top = Math.max(
    ...bars.map(({ value }) => value),
    reference?.value ?? 0,
  );
  const share = (value: number): number => (top > 0 ? (value / top) * 100 : 0);
  const at = reference ? share(reference.value) : 0;

  return (
    <div>
      {reference ? (
        <div className="relative h-7 text-xs leading-5 text-secondary">
          <div className={`absolute inset-y-0 ${plot}`}>
            <span
              className="absolute whitespace-nowrap"
              style={at > 50 ? { right: `${100 - at}%` } : { left: `${at}%` }}
            >
              {reference.label}
            </span>
          </div>
        </div>
      ) : null}
      <div className="relative">
        <div aria-hidden="true" className={`absolute inset-y-0 ${plot}`}>
          <span className="absolute inset-y-0 left-0 w-px bg-white/15" />
        </div>
        <ul>
          {bars.map(({ label, note, value, shown, detail, content }) => {
            const isOpen = open === label;
            return (
              <li key={label}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpen(isOpen ? null : label)}
                  className="group relative flex min-h-14 w-full items-center text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber"
                >
                  <span className="w-[8.25rem] shrink-0 pr-3 text-sm leading-5">
                    <span className="block break-words text-primary">
                      {label}
                    </span>
                    <span className="block text-secondary">{note}</span>
                  </span>
                  <span className="relative mr-[4.5rem] h-5 min-w-0 flex-1">
                    <span
                      className="absolute inset-y-0 left-0 min-w-0.5 rounded-r bg-[#14a0b0] transition-[filter] group-hover:brightness-110 group-focus-visible:brightness-110"
                      style={{ width: `${share(value)}%` }}
                    />
                    <span
                      className="absolute top-0 z-[1] ml-1 whitespace-nowrap bg-bg px-1 text-sm leading-5 tabular-nums text-primary"
                      style={{ left: `${share(value)}%` }}
                    >
                      {shown}
                    </span>
                  </span>
                  <span className="sr-only">. {detail}</span>
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute bottom-full left-[8.25rem] z-10 hidden max-w-[calc(100%-8.25rem)] rounded-md border border-white/15 bg-surface-elevated px-3 py-2 text-xs leading-5 text-secondary shadow-panel group-hover:block group-focus-visible:block"
                  >
                    <span className="block text-sm font-semibold text-primary">
                      {shown}
                    </span>
                    {label}, {note}. {detail}
                  </span>
                </button>
                {isOpen ? (
                  // Over the lines of the chart, which would cross the text.
                  <div className="relative z-[1] bg-bg pb-3">{content}</div>
                ) : null}
              </li>
            );
          })}
        </ul>
        {reference ? (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-y-0 ${plot}`}
          >
            <span
              className="absolute inset-y-0 w-[1.5px]"
              style={{
                left: `${at}%`,
                background:
                  'repeating-linear-gradient(to bottom, rgb(var(--text-secondary-rgb)) 0 6px, transparent 6px 10px)',
              }}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}
