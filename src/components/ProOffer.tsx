import { ArrowUpRight, Check, LoaderCircle } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';

import { site } from '../config/site';
import { useAccount } from '../hooks/useAccount';
import { joinWaitlist } from '../utils/account';
import { trackEvent } from '../utils/analytics';

const bigButton =
  'inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-amber px-5 font-display text-base font-semibold text-bg transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber';

interface ProOfferProps {
  /** Where the offer is shown; recorded with waitlist sign-ups. */
  source: string;
}

/**
 * The way into Pro, whichever one is switched on: a subscription when payments
 * are set up, a payment link when VITE_PRO_CHECKOUT_URL is set, otherwise the
 * waitlist when the server can store emails, otherwise a plain "not open yet".
 */
export function ProOffer({ source }: ProOfferProps) {
  const { status } = useAccount();
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [joined, setJoined] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const emailId = useId();

  if (status?.billingOpen) {
    return (
      <Link
        to="/app/you#plan"
        onClick={() => trackEvent('pro_interest', { source })}
        className={bigButton}
      >
        See the price and get Pro
      </Link>
    );
  }

  if (site.checkoutUrl) {
    return (
      <div>
        <a
          href={site.checkoutUrl}
          target="_blank"
          rel="noopener"
          onClick={() => trackEvent('pro_interest', { source })}
          className={bigButton}
        >
          Get Pro
          <ArrowUpRight size={18} aria-hidden="true" />
        </a>
        <p className="mt-2 text-xs leading-5 text-muted">
          After you pay, you get a Pro key to paste into the app. It works on
          any device.
        </p>
      </div>
    );
  }

  if (!status) {
    return <div className="min-h-12" aria-hidden="true" />;
  }

  if (!status.waitlistOpen) {
    return (
      <p className="flex min-h-12 items-center rounded-lg border border-dashed border-white/15 px-4 text-sm text-secondary">
        Pro isn't open yet. The free plan has everything you need to start.
      </p>
    );
  }

  if (joined) {
    return (
      <p
        role="status"
        className="flex min-h-12 items-center gap-2 rounded-lg border border-cyan/40 bg-cyan/10 px-4 text-sm text-primary"
      >
        <Check size={16} className="shrink-0 text-cyan" aria-hidden="true" />
        You're on the list. We'll email you when Pro opens.
      </p>
    );
  }

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (sending) return;

    setSending(true);
    setError(null);
    const result = await joinWaitlist(email, source);
    setSending(false);

    if (result.ok) {
      setJoined(true);
      trackEvent('waitlist_joined', { source });
    } else {
      setError(result.error);
    }
  };

  return (
    <form onSubmit={(event) => void submit(event)} noValidate>
      <label
        htmlFor={emailId}
        className="mb-2 block text-xs font-medium text-muted"
      >
        Get an email when Pro opens
      </label>
      <div className="flex gap-2">
        <input
          id={emailId}
          type="email"
          inputMode="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@example.com"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${emailId}-error` : undefined}
          className="min-h-12 min-w-0 flex-1 rounded-lg border border-white/15 bg-bg/60 px-3 text-sm text-primary outline-none transition-colors placeholder:text-muted focus:border-cyan focus:ring-2 focus:ring-cyan/30"
        />
        <button
          type="submit"
          disabled={sending || email.trim().length === 0}
          className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-lg border border-amber px-4 text-sm font-semibold text-amber transition hover:bg-amber/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber disabled:cursor-not-allowed disabled:border-white/15 disabled:text-muted"
        >
          {sending ? (
            <LoaderCircle
              size={16}
              className="animate-spin"
              aria-hidden="true"
            />
          ) : null}
          Notify me
        </button>
      </div>
      {error ? (
        <p
          id={`${emailId}-error`}
          role="alert"
          className="mt-2 text-xs text-amber"
        >
          {error}
        </p>
      ) : null}
    </form>
  );
}
