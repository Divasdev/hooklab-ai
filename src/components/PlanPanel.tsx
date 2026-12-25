import { Check } from 'lucide-react';

import { site } from '../config/site';
import { actionLabels, labelledActions } from '../data/plans';
import { useAccount } from '../hooks/useAccount';
import { useBilling } from '../hooks/useBilling';
import { billingMessage } from '../services/billingService';
import type { SubscriptionState } from '../types/billing';
import { isProOnly, planLimits } from '../types/plans';
import {
  formatResetIn,
  refreshAccount,
  removeLicenseKey,
} from '../utils/account';
import { formatPrice } from '../utils/planPrice';
import { BuyPro } from './billing/BuyPro';
import { PaymentHistory } from './billing/PaymentHistory';
import { PlanCompare } from './billing/PlanCompare';
import { ProKeyForm } from './billing/ProKeyForm';
import { SubscriptionStatus } from './billing/SubscriptionStatus';
import { Notice } from './Notice';
import { ProOffer } from './ProOffer';
import { quietButton } from './styles';

const formatDate = (timestamp: number): string =>
  new Date(timestamp).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

/** Today's usage, the subscription, what Pro adds and where a key is entered. */
export function PlanPanel() {
  const { status } = useAccount();
  const { data: billing, error, refetch, isFetching } = useBilling();

  const isPro = status?.plan === 'pro';
  const stale = !status || status.resetAt <= Date.now();
  const actions = labelledActions.filter(
    (action) => isPro || !isProOnly(action),
  );
  const subscriptions = billing?.subscriptions ?? [];
  const isOver: SubscriptionState[] = ['ended'];
  const hasSubscription = subscriptions.some(
    ({ state }) => !isOver.includes(state),
  );
  const retry = (
    <button
      type="button"
      disabled={isFetching}
      onClick={() => {
        void refetch();
        void refreshAccount();
      }}
      className={quietButton}
    >
      Try again
    </button>
  );

  return (
    <div className="space-y-10">
      {error && !billing ? (
        <Notice action={retry}>{billingMessage(error)}</Notice>
      ) : status?.planUnsure ? (
        <Notice action={retry}>
          We couldn't check whether this account has Pro, so you see the free
          limits for now.
        </Notice>
      ) : null}
      <div className="grid gap-x-12 gap-y-10 lg:grid-cols-2">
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
                    <span className="text-secondary">
                      {actionLabels[action]}
                    </span>
                    <span className="tabular-nums text-primary">
                      {count ?? '–'} of {limit}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
                    <div
                      className={`h-full rounded-full ${used >= limit ? 'bg-amber' : 'bg-cyan'}`}
                      style={{
                        width: `${Math.min(100, (used / limit) * 100)}%`,
                      }}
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

        <div className="space-y-8">
          {subscriptions.map((subscription) => (
            <SubscriptionStatus
              key={subscription.id}
              subscription={subscription}
            />
          ))}

          {status?.proSource === 'key' ||
          (isPro && status.licenseExpiresAt !== undefined) ? (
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
          ) : null}

          {isPro || hasSubscription ? null : (
            <div>
              <h3 className="text-sm font-semibold text-primary">
                What Pro adds
              </h3>
              <div className="mb-5 mt-1">
                <PlanCompare />
              </div>
              {billing?.open ? (
                <BuyPro {...billing} />
              ) : (
                <>
                  <p className="mb-3 text-sm text-primary">
                    {site.proPrice ||
                      billing?.prices.map(formatPrice).join(' or ') ||
                      "The price of Pro isn't set yet."}
                  </p>
                  <ProOffer source="you_page" />
                </>
              )}
            </div>
          )}

          {isPro ? null : <ProKeyForm />}
        </div>
      </div>
      {billing ? <PaymentHistory payments={billing.payments} /> : null}
    </div>
  );
}
