import type { BillingPlan, PlanPrice } from '../types/billing';

export const planNames: Record<BillingPlan, string> = {
  pro_monthly: 'Pro, monthly',
  pro_yearly: 'Pro, yearly',
};

export const periodNames: Record<BillingPlan, string> = {
  pro_monthly: 'month',
  pro_yearly: 'year',
};

/** From the smallest unit, as it is stored: 19900 and "INR" are "₹199". */
export const formatAmount = (amount: number, currency: string): string => {
  const digits =
    new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency,
    }).resolvedOptions().maximumFractionDigits ?? 2;
  const factor = 10 ** digits;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    minimumFractionDigits: amount % factor === 0 ? 0 : digits,
  }).format(amount / factor);
};

export const formatPrice = ({ plan, amount, currency }: PlanPrice): string =>
  `${formatAmount(amount, currency)} a ${periodNames[plan]}`;

export const formatDate = (time: number): string =>
  new Date(time).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
