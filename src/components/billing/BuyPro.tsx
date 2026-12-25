import { ArrowUpRight, LoaderCircle } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import { useAccountId } from '../../hooks/useAccountData';
import { useAuth } from '../../hooks/useAuth';
import { useStartSubscription } from '../../hooks/useBilling';
import { BillingError, billingMessage } from '../../services/billingService';
import type { BillingOverview } from '../../types/billing';
import { trackEvent } from '../../utils/analytics';
import { formatPrice, periodNames } from '../../utils/planPrice';
import { signInPath } from '../../utils/returnPath';
import { ChoiceGroup } from '../ChoiceGroup';
import { Notice } from '../Notice';
import { primaryButton, quietButton } from '../styles';

/** Choosing how to pay and going to the payment page. */
export function BuyPro({ prices, mode }: BillingOverview) {
  const userId = useAccountId();
  const { signOut } = useAuth();
  const start = useStartSubscription();
  const [wanted, setWanted] = useState(prices[0]?.plan);
  const chosen = prices.find(({ plan }) => plan === wanted) ?? prices[0];
  if (!chosen) return null;

  const pay = async (): Promise<void> => {
    trackEvent('pro_interest', { source: 'checkout' });
    // Opened on the click itself: later on, browsers block a new tab. If this
    // one is blocked too, the status above has the link.
    const tab = window.open('', '_blank');
    if (tab) {
      tab.opener = null;
      tab.document.title = 'Opening the payment page';
      tab.document.body.textContent = 'Opening the payment page…';
    }
    try {
      const url = await start.mutateAsync(chosen.plan);
      tab?.location.replace(url);
    } catch {
      // The reason is shown below, from start.error.
      tab?.close();
    }
  };

  return (
    <div>
      {prices.length > 1 ? (
        <ChoiceGroup
          label="How do you want to pay?"
          values={prices.map(({ plan }) => plan)}
          selectedValue={chosen.plan}
          disabled={start.isPending}
          formatValue={(value) => {
            const price = prices.find(({ plan }) => plan === value);
            return price ? formatPrice(price) : value;
          }}
          onChange={setWanted}
        />
      ) : (
        <p className="text-base font-semibold text-primary">
          {formatPrice(chosen)}
        </p>
      )}
      {userId ? (
        <button
          type="button"
          disabled={start.isPending}
          onClick={() => void pay()}
          className={`${primaryButton} mt-4`}
        >
          {start.isPending ? (
            <LoaderCircle
              size={16}
              className="animate-spin"
              aria-hidden="true"
            />
          ) : null}
          Get Pro
          <ArrowUpRight size={16} aria-hidden="true" />
        </button>
      ) : (
        <Link
          to={signInPath('/settings#plan')}
          className={`${primaryButton} mt-4`}
        >
          Sign in to get Pro
        </Link>
      )}
      {start.error ? (
        <div className="mt-3">
          <Notice
            action={
              start.error instanceof BillingError &&
              start.error.problem === 'session' ? (
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className={quietButton}
                >
                  Sign in again
                </button>
              ) : null
            }
          >
            {billingMessage(start.error)}
          </Notice>
        </div>
      ) : null}
      <p className="mt-3 max-w-[60ch] text-sm leading-6 text-secondary">
        {userId
          ? 'You pay on a page of Razorpay, in a new tab. HookLab never sees your card or UPI details.'
          : 'Pro belongs to your account, so it works wherever you sign in.'}{' '}
        It renews every {periodNames[chosen.plan]} until you cancel. You can
        cancel here at any time and keep Pro for the time you paid for.
      </p>
      {mode === 'test' ? (
        <p className="mt-2 text-sm text-amber">Test mode: no money moves.</p>
      ) : null}
    </div>
  );
}
