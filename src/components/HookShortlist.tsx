import { LoaderCircle, Scale, X } from 'lucide-react';

import type { HookResult, HookWindow } from '../types/hooks';
import { estimateSpeakSeconds, speakFit } from '../utils/speakTime';
import { plainIconButton, primaryButton, quietButton } from './styles';

interface HookShortlistProps {
  hooks: HookResult[];
  hookWindow: HookWindow;
  isComparing: boolean;
  /** Said under the button when comparing isn't possible right now. */
  blocked?: string;
  onCompare: () => void;
  onRemove: (hook: HookResult) => void;
  onClear: () => void;
}

/** The two hooks a creator can't choose between, next to each other. */
export function HookShortlist({
  hooks,
  hookWindow,
  isComparing,
  blocked,
  onCompare,
  onRemove,
  onClear,
}: HookShortlistProps) {
  if (hooks.length === 0) return null;
  const isFull = hooks.length === 2;

  return (
    <section
      aria-labelledby="shortlist-title"
      className="rounded-xl border border-amber/40 bg-surface p-4"
    >
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4">
        <h3
          id="shortlist-title"
          className="font-display text-lg font-semibold text-primary"
        >
          Your shortlist
        </h3>
        <button type="button" onClick={onClear} className={quietButton}>
          Clear
        </button>
      </div>
      <ul className="mt-1 grid gap-x-8 sm:grid-cols-2">
        {hooks.map((hook) => {
          const seconds = estimateSpeakSeconds(hook.text);
          const over = speakFit(seconds, hookWindow) === 'over';
          return (
            <li
              key={hook.framework}
              className="flex items-start gap-3 border-t border-white/10 py-3"
            >
              <div className="min-w-0 flex-1">
                <p className="break-words font-display font-semibold leading-6 text-primary">
                  {hook.text}
                </p>
                <p
                  className={`mt-1 text-sm tabular-nums ${over ? 'text-red' : 'text-secondary'}`}
                >
                  About {seconds} s
                </p>
              </div>
              <button
                type="button"
                aria-label="Take this hook off the shortlist"
                title="Take off the shortlist"
                onClick={() => onRemove(hook)}
                className={plainIconButton}
              >
                <X size={16} aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>
      {isFull ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1">
          <button
            type="button"
            disabled={isComparing || Boolean(blocked)}
            onClick={onCompare}
            className={primaryButton}
          >
            {isComparing ? (
              <LoaderCircle
                size={16}
                aria-hidden="true"
                className="motion-safe:animate-spin"
              />
            ) : (
              <Scale size={16} aria-hidden="true" />
            )}
            {isComparing ? 'Comparing…' : 'Compare these two'}
          </button>
          <p className="text-sm text-secondary">
            {blocked ?? 'Uses one cut. Your hooks stay here.'}
          </p>
        </div>
      ) : (
        <p className="text-sm leading-6 text-secondary">
          Shortlist one more to put them side by side.
        </p>
      )}
    </section>
  );
}
