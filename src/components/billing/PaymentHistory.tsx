import type { PaymentView } from '../../types/billing';
import { formatAmount, formatDate, planNames } from '../../utils/planPrice';

const statusOf = ({ status, refunded, amount, currency }: PaymentView) => {
  if (status === 'failed') return "Didn't go through";
  if (status === 'mismatch') return 'Being checked: contact us';
  if (refunded === 0) return 'Paid';
  return refunded >= amount
    ? 'Given back'
    : `Paid, ${formatAmount(refunded, currency)} given back`;
};

/** Every payment of the account, newest first. */
export function PaymentHistory({ payments }: { payments: PaymentView[] }) {
  if (payments.length === 0) return null;
  return (
    <div>
      <h3 className="text-sm font-semibold text-primary">Payments</h3>
      <ul className="mt-2 divide-y divide-white/10 border-y border-white/10 text-sm leading-6">
        {payments.map((payment) => {
          const { id, ref, plan, amount, currency, at } = payment;
          return (
            <li
              key={id}
              className="grid gap-x-6 py-3 sm:grid-cols-[9rem_minmax(0,1fr)_auto]"
            >
              <span className="text-secondary">{formatDate(at)}</span>
              <span className="min-w-0">
                <span className="text-primary">{planNames[plan]}</span>
                {payment.status === 'paid' &&
                payment.periodStart &&
                payment.periodEnd ? (
                  <span className="block text-secondary">
                    {formatDate(payment.periodStart)} to{' '}
                    {formatDate(payment.periodEnd)}
                  </span>
                ) : null}
                <span className="block break-all text-secondary">
                  Payment number {ref}
                </span>
              </span>
              <span className="sm:text-right">
                <span className="tabular-nums text-primary">
                  {formatAmount(amount, currency)}
                </span>
                <span className="block text-secondary">
                  {statusOf(payment)}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-sm leading-6 text-secondary">
        Razorpay emails you a receipt for each payment. Quote the payment number
        if you need help with one.
      </p>
    </div>
  );
}
