import { Check, LoaderCircle } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';

import { site } from '../config/site';
import { actionLabels, labelledActions, proPoints } from '../data/plans';
import { useAccount } from '../hooks/useAccount';
import { isProOnly, planLimits } from '../types/plans';
import {
  activateLicenseKey,
  formatResetIn,
  removeLicenseKey,
} from '../utils/account';
import { trackEvent } from '../utils/analytics';
import { ProOffer } from './ProOffer';
import { field, fieldLabel, quietButton, secondaryButton } from './styles';

const formatDate = (timestamp: number): string =>
  new Date(timestamp).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

/** Today's usage, what Pro adds, and where a Pro key is entered. */
export function PlanPanel() {
  const { status, licenseKey } = useAccount();
  const [keyInput, setKeyInput] = useState('');
  const [checking, setChecking] = useState(false);
  const [keyError, setKeyError] = useState<string | null>(null);
  const keyId = useId();

  const isPro = status?.plan === 'pro';
  const stale = !status || status.resetAt <= Date.now();
  const actions = labelledActions.filter(
    (action) => isPro || !isProOnly(action),
  );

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
    <div className="grid gap-x-12 gap-y-8 lg:grid-cols-2">
      <div>
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="text-sm font-semibold text-primary">
            {isPro ? 'Pro' : 'Free'} plan, today
          </h3>
          {stale ? null : (
            <p className="text-xs text-secondary">
              Resets in {formatResetIn(status.resetAt)}
            </p>
          )}
        </div>
        <ul className="mt-3 space-y-3">
          {actions.map((action) => {
            const limit =
              status?.usage[action]?.limit ??
              planLimits[isPro ? 'pro' : 'free'][action];
            const count = stale ? undefined : status.usage[action]?.used;
            const used = count ?? 0;

            return (
              <li key={action}>
                <div className="flex justify-between gap-3 text-sm">
                  <span className="text-secondary">{actionLabels[action]}</span>
                  <span className="tabular-nums text-primary">
                    {count ?? '–'} of {limit}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div
                    className={`h-full rounded-full ${used >= limit ? 'bg-amber' : 'bg-cyan'}`}
                    style={{ width: `${Math.min(100, (used / limit) * 100)}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
        <p className="mt-3 text-xs leading-5 text-secondary">
          One cut is one run of Generate, Roast or Compare. Requests that fail
          are not counted.
        </p>
      </div>

      {isPro ? (
        <div>
          <p className="flex items-start gap-2 text-sm leading-6 text-primary">
            <Check
              size={16}
              className="mt-1 shrink-0 text-cyan"
              aria-hidden="true"
            />
            Pro is active on this device
            {status.licenseExpiresAt
              ? ` until ${formatDate(status.licenseExpiresAt)}`
              : ''}
            .
          </p>
          <button
            type="button"
            onClick={removeLicenseKey}
            className={`${quietButton} -mx-2 mt-2 underline underline-offset-4`}
          >
            Remove the key from this device
          </button>
        </div>
      ) : (
        <div className="space-y-7">
          <div>
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="text-sm font-semibold text-primary">
                What Pro adds
              </h3>
              {site.proPrice ? (
                <p className="text-sm text-amber">{site.proPrice}</p>
              ) : null}
            </div>
            <ul className="mb-4 mt-2 space-y-1.5 text-sm leading-6 text-secondary">
              {proPoints.map((point) => (
                <li key={point} className="flex gap-2">
                  <Check
                    size={15}
                    aria-hidden="true"
                    className="mt-1 shrink-0 text-cyan"
                  />
                  {point}
                </li>
              ))}
            </ul>
            <ProOffer source="you_page" />
          </div>

          <form onSubmit={(event) => void activate(event)} noValidate>
            <label htmlFor={keyId} className={fieldLabel}>
              Have a Pro key?
            </label>
            <div className="flex gap-2">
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
                className={field}
              />
              <button
                type="submit"
                disabled={checking || keyInput.trim().length === 0}
                className={`${secondaryButton} shrink-0`}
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
                className="mt-2 text-sm text-amber"
              >
                {keyError}
              </p>
            ) : licenseKey && status?.licenseError ? (
              <p role="alert" className="mt-2 text-sm text-amber">
                The key saved on this device stopped working:{' '}
                {status.licenseError}
              </p>
            ) : null}
          </form>
        </div>
      )}
    </div>
  );
}
