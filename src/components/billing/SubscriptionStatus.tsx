import { ArrowUpRight } from 'lucide-react';
import { useState } from 'react';

import {
  useCancelSubscription,
  useCheckSubscription,
} from '../../hooks/useBilling';
import { BillingError, billingMessage } from '../../services/billingService';
import type { SubscriptionView } from '../../types/billing';
import { formatDate, formatPrice, planNames } from '../../utils/planPrice';
import { showToast } from '../../utils/toast';
import { Notice } from '../Notice';
import { primaryButton, quietButton, secondaryButton } from '../styles';
import { ConfirmDialog } from '../ui/ConfirmDialog';

interface Wording {
  title: string;
  text: string;
  /** What cancelling now would do. Without it there is nothing to cancel. */
  cancel?: string;
}

const describe = (subscription: SubscriptionView): Wording => {
  const { state, refunded, checkoutUrl, renewsAt, proUntil } = subscription;
  const price = formatPrice(subscription);
  const until = proUntil ? formatDate(proUntil) : null;
  const back = 'this account goes back to the free plan. Your work stays.';
  const noMore = 'No more payments will be taken.';

  if (state === 'unpaid') {
    return checkoutUrl
      ? {
          title: 'Waiting for your payment',
          text: `${planNames[subscription.plan]}, ${price}. Pro starts when Razorpay confirms the payment, usually within a minute. This page updates by itself.`,
          cancel:
            'The payment page closes and nothing is charged. You can get Pro again at any time.',
        }
      : {
          title: 'Your payment is being confirmed',
          text: `${planNames[subscription.plan]}, ${price}. Razorpay hasn't confirmed the payment yet. With some banks this takes a few hours. This page updates by itself.`,
          cancel: `The subscription stops before Pro has started. ${noMore} If your bank did take money, contact us.`,
        };
  }
  if (state === 'active') {
    const isDue = renewsAt !== null && renewsAt <= Date.now();
    return {
      title: `${planNames[subscription.plan]}, is active`,
      text: isDue
        ? `${price}. The renewal is being confirmed. Pro stays on meanwhile.`
        : `${price}. It renews by itself${renewsAt ? ` on ${formatDate(renewsAt)}` : ''}, until you cancel.`,
      cancel: isDue
        ? `${noMore} The time you paid for is over, so Pro ends right away and ${back}`
        : `${noMore} Pro stays on until ${until}. After that, ${back} A cancelled subscription can't be switched back on, but you can get Pro again after that day.`,
    };
  }
  if (state === 'retrying') {
    return {
      title: "The last payment didn't go through",
      text: `Pro stays on until ${until} while Razorpay tries again. To pay another way, use the link in the email Razorpay sent you.`,
      cancel: `${noMore} The time you paid for is over, so Pro ends right away and ${back}`,
    };
  }
  if (state === 'paused') {
    return {
      title: 'Your subscription is on hold',
      text: `Payments are paused at Razorpay or your bank. Pro stays on until ${until}, the end of the time you paid for.`,
      cancel: `${noMore} Pro stays on until ${until}. After that, ${back}`,
    };
  }
  if (state === 'stopped') {
    return {
      title: 'Pro has stopped',
      text: refunded
        ? "Your last payment was given back, so Pro ended. The subscription itself still runs and can take the next payment. Cancel it if you don't want that."
        : "The renewal wasn't paid. Pay with the link in the email Razorpay sent you and Pro comes back, or cancel and start again.",
      cancel: `${noMore} After this you can get Pro again at any time.`,
    };
  }
  if (state === 'ending') {
    return {
      title: `Pro ends on ${until}`,
      text: "Your subscription won't renew and no more payments are taken. You keep Pro until then, and can get it again after that day.",
    };
  }
  return {
    title: 'Your Pro subscription has ended',
    text: refunded
      ? 'The last payment was given back. No more payments are taken.'
      : 'No more payments are taken.',
  };
};

/** How things stand with one subscription, and what can be done about it. */
export function SubscriptionStatus({
  subscription,
}: {
  subscription: SubscriptionView;
}) {
  const cancel = useCancelSubscription();
  const check = useCheckSubscription();
  const [asking, setAsking] = useState(false);
  const { id, state, checkoutUrl, mode } = subscription;
  const { title, text, cancel: cancelText } = describe(subscription);
  const problem = cancel.error ?? check.error;
  const isUnpaid = state === 'unpaid';

  return (
    <div>
      <div role="status">
        <h3 className="text-base font-semibold text-primary">{title}</h3>
        <p className="mt-1 max-w-[65ch] text-sm leading-6 text-secondary">
          {text}
        </p>
      </div>
      {mode === 'test' ? (
        <p className="mt-1 text-sm text-amber">Test mode: no money moves.</p>
      ) : null}
      {cancelText ? (
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
          {checkoutUrl ? (
            <a
              href={checkoutUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={primaryButton}
            >
              Open the payment page
              <ArrowUpRight size={16} aria-hidden="true" />
            </a>
          ) : null}
          {state === 'active' ? null : (
            <button
              type="button"
              disabled={check.isPending}
              onClick={() => {
                cancel.reset();
                check.mutate(id);
              }}
              className={secondaryButton}
            >
              {check.isPending ? 'Checking…' : 'Check again'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setAsking(true)}
            className={`${quietButton} underline underline-offset-4`}
          >
            {isUnpaid ? 'Cancel this' : 'Cancel subscription'}
          </button>
        </div>
      ) : null}
      {problem ? (
        <div className="mt-3">
          <Notice>
            {problem instanceof BillingError && problem.problem === 'closed'
              ? "Subscriptions can't be changed here right now. Nothing was changed. Try again later."
              : billingMessage(problem)}
          </Notice>
        </div>
      ) : null}
      {asking && cancelText ? (
        <ConfirmDialog
          title={
            isUnpaid ? 'Cancel this payment?' : 'Cancel your subscription?'
          }
          confirmLabel={isUnpaid ? 'Cancel the payment' : 'Cancel subscription'}
          busy={cancel.isPending}
          onClose={() => setAsking(false)}
          onConfirm={() => {
            check.reset();
            cancel.mutate(id, {
              onSuccess: () =>
                showToast(
                  isUnpaid
                    ? 'Cancelled. Nothing was charged.'
                    : 'Cancelled. No more payments will be taken.',
                ),
              onSettled: () => setAsking(false),
            });
          }}
        >
          {cancelText}
        </ConfirmDialog>
      ) : null}
    </div>
  );
}
