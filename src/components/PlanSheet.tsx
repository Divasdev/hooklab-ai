import { Check, LoaderCircle, X } from 'lucide-react';
import { useId, useRef, useState, type FormEvent } from 'react';

import { site } from '../config/site';
import { useAccount } from '../hooks/useAccount';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { meteredActions, planLimits, type MeteredAction } from '../types/plans';
import {
  activateLicenseKey,
  formatResetIn,
  removeLicenseKey,
} from '../utils/account';
import { trackEvent } from '../utils/analytics';
import { ProOffer } from './ProOffer';

interface PlanSheetProps {
  isOpen: boolean;
  onClose: () => void;
}

const actionLabels: Record<MeteredAction, string> = {
  generate: 'Cuts',
  rewrite: 'Rewrites',
  expand: 'Script outlines',
};

const formatDate = (timestamp: number): string =>
  new Date(timestamp).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

/** Today's usage, what Pro adds, and where a Pro key is entered. */
export function PlanSheet({ isOpen, onClose }: PlanSheetProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const { status, licenseKey } = useAccount();
  const [keyInput, setKeyInput] = useState('');
  const [checking, setChecking] = useState(false);
  const [keyError, setKeyError] = useState<string | null>(null);
  const titleId = useId();
  const keyId = useId();

  useDialogFocus(isOpen, panelRef, onClose);

  if (!isOpen) return null;

  const isPro = status?.plan === 'pro';
  const stale = !status || status.resetAt <= Date.now();

  const activate = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (checking) return;

    setChecking(true);
    setKeyError(null);
    const result = await activateLicenseKey(keyInput);
    setChecking(false);

    if (result.ok) {
      setKeyInput('');
      trackEvent('pro_key_added');
    } else {
      setKeyError(result.error);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col justify-end bg-black/60 md:items-center md:justify-center"
      onMouseDown={(event) => {
        if (
          panelRef.current &&
          !panelRef.current.contains(event.target as Node)
        ) {
          onClose();
        }
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="pb-safe flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-white/10 bg-surface shadow-panel motion-safe:animate-cardIn md:max-w-md md:rounded-xl"
      >
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3">
          <h2
            id={titleId}
            className="font-display text-xl font-semibold text-primary"
          >
            {isPro ? 'HookLab Pro' : 'Your plan'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close plan"
            className="grid h-11 w-11 place-items-center rounded-md border border-white/10 text-muted transition-colors hover:border-cyan/50 hover:text-cyan focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-6 overflow-y-auto px-5 py-5">
          <section aria-label="Today's usage">
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="text-sm font-semibold text-primary">
                {isPro ? 'Pro' : 'Free'} plan · today
              </h3>
              {stale ? null : (
                <p className="text-xs text-muted">
                  Resets in {formatResetIn(status.resetAt)}
                </p>
              )}
            </div>
            <dl className="mt-3 space-y-3">
              {meteredActions.map((action) => {
                const limit =
                  status?.usage[action]?.limit ??
                  planLimits[isPro ? 'pro' : 'free'][action];
                const count = stale ? undefined : status.usage[action]?.used;
                const used = count ?? 0;

                return (
                  <div key={action}>
                    <div className="flex justify-between text-sm">
                      <dt className="text-secondary">{actionLabels[action]}</dt>
                      <dd className="tabular-nums text-primary">
                        {count ?? '—'} of {limit}
                      </dd>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
                      <div
                        className={`h-full rounded-full ${used >= limit ? 'bg-amber' : 'bg-cyan'}`}
                        style={{
                          width: `${Math.min(100, (used / limit) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </dl>
            <p className="mt-3 text-xs leading-5 text-muted">
              One cut is one run of Generate, Roast or Compare. Requests that
              fail are not counted.
            </p>
          </section>

          {isPro ? (
            <section className="border-t border-white/10 pt-5">
              <p className="flex items-center gap-2 text-sm text-primary">
                <Check size={16} className="text-cyan" aria-hidden="true" />
                Pro is active on this device
                {status.licenseExpiresAt
                  ? ` until ${formatDate(status.licenseExpiresAt)}`
                  : ''}
                .
              </p>
              <button
                type="button"
                onClick={removeLicenseKey}
                className="mt-3 inline-flex min-h-11 items-center text-sm text-secondary underline underline-offset-4 transition-colors hover:text-amber focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
              >
                Remove the key from this device
              </button>
            </section>
          ) : (
            <>
              <section className="border-t border-white/10 pt-5">
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="text-sm font-semibold text-primary">Pro</h3>
                  {site.proPrice ? (
                    <p className="text-sm text-amber">{site.proPrice}</p>
                  ) : null}
                </div>
                <ul className="mb-4 mt-2 space-y-1.5 text-sm leading-6 text-secondary">
                  <li>{planLimits.pro.generate} cuts a day</li>
                  <li>
                    {planLimits.pro.rewrite} rewrites and{' '}
                    {planLimits.pro.expand} script outlines a day
                  </li>
                  <li>One key that works on every device you use</li>
                </ul>
                <ProOffer source="plan_sheet" />
              </section>

              <section className="border-t border-white/10 pt-5">
                <form onSubmit={(event) => void activate(event)} noValidate>
                  <label
                    htmlFor={keyId}
                    className="block text-sm font-semibold text-primary"
                  >
                    Have a Pro key?
                  </label>
                  <div className="mt-2 flex gap-2">
                    <input
                      id={keyId}
                      type="text"
                      value={keyInput}
                      onChange={(event) => setKeyInput(event.target.value)}
                      placeholder="HL1-…"
                      autoComplete="off"
                      autoCapitalize="off"
                      spellCheck={false}
                      aria-invalid={keyError ? true : undefined}
                      aria-describedby={keyError ? `${keyId}-error` : undefined}
                      className="min-h-12 min-w-0 flex-1 rounded-lg border border-white/15 bg-bg/60 px-3 font-mono text-sm text-primary outline-none transition-colors placeholder:text-muted focus:border-cyan focus:ring-2 focus:ring-cyan/30"
                    />
                    <button
                      type="submit"
                      disabled={checking || keyInput.trim().length === 0}
                      className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-lg border border-white/15 px-4 text-sm font-semibold text-primary transition hover:border-cyan/60 hover:text-cyan focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber disabled:cursor-not-allowed disabled:text-muted"
                    >
                      {checking ? (
                        <LoaderCircle
                          size={16}
                          className="animate-spin"
                          aria-hidden="true"
                        />
                      ) : null}
                      Activate
                    </button>
                  </div>
                  {keyError ? (
                    <p
                      id={`${keyId}-error`}
                      role="alert"
                      className="mt-2 text-xs text-amber"
                    >
                      {keyError}
                    </p>
                  ) : licenseKey && status?.licenseError ? (
                    <p role="alert" className="mt-2 text-xs text-amber">
                      The key saved on this device stopped working:{' '}
                      {status.licenseError}
                    </p>
                  ) : null}
                </form>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
