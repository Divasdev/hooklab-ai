import type { PlanEntry } from '../types/calendar';
import type {
  Deal,
  DealFee,
  DealStage,
  Deliverable,
  DeliverableStatus,
  Money,
  Payment,
  PaymentStatus,
} from '../types/deals';
import { projectLimits, type ProjectFields } from '../types/projects';
import type { Script } from '../types/scripts';
import { addDays } from './dates';
import { newEntry } from './planEntries';

/** Days below are calendar days; `today` is the day in the creator's own zone. */

export const isOver = (stage: DealStage): boolean =>
  stage === 'closed' || stage === 'lost';

// --- Payments --------------------------------------------------------------------

/** Neither paid nor called off. */
export const isOpen = ({ status }: Pick<Payment, 'status'>): boolean =>
  status === 'expected' || status === 'invoiced';

/** On the due day itself nothing is late yet. */
const isPast = (day: string | null, today: string): boolean =>
  day !== null && day < today;

export const paymentState = (
  payment: Pick<Payment, 'status' | 'dueDay'>,
  today: string,
): PaymentStatus | 'late' =>
  isOpen(payment) && isPast(payment.dueDay, today) ? 'late' : payment.status;

/** The days that go with a status, so the two can never disagree. */
export const withPaymentStatus = (
  payment: Pick<Payment, 'invoicedDay' | 'paidDay'>,
  status: PaymentStatus,
  today: string,
): Pick<Payment, 'status' | 'invoicedDay' | 'paidDay'> => ({
  status,
  invoicedDay:
    status === 'expected'
      ? null
      : status === 'invoiced'
        ? (payment.invoicedDay ?? today)
        : payment.invoicedDay,
  paidDay: status === 'paid' ? (payment.paidDay ?? today) : null,
});

export interface Totals {
  currency: string;
  /** Everything still to come. "invoiced" and "late" are parts of this. */
  open: number;
  invoiced: number;
  late: number;
  paid: number;
}

/**
 * One line per currency. Amounts of two currencies are never added up, and
 * nothing is converted: there is no exchange rate in this app.
 */
export const totalsOf = (
  payments: ReadonlyArray<
    Pick<Payment, 'amount' | 'currency' | 'status' | 'dueDay'>
  >,
  today: string,
): Totals[] => {
  const byCurrency = new Map<string, Totals & { count: number }>();
  for (const payment of payments) {
    if (payment.status === 'cancelled') continue;
    const { currency, amount } = payment;
    const totals = byCurrency.get(currency) ?? {
      ...{ currency, open: 0, invoiced: 0, late: 0, paid: 0, count: 0 },
    };
    totals.count += 1;
    if (payment.status === 'paid') totals.paid += amount;
    else totals.open += amount;
    if (payment.status === 'invoiced') totals.invoiced += amount;
    if (paymentState(payment, today) === 'late') totals.late += amount;
    byCurrency.set(currency, totals);
  }
  return [...byCurrency.values()]
    .sort((a, b) => b.count - a.count || a.currency.localeCompare(b.currency))
    .map(({ currency, open, invoiced, late, paid }) => ({
      ...{ currency, open, invoiced, late, paid },
    }));
};

/**
 * How much of the fee no payment covers yet; below zero when the payments come
 * to more. Null without a fee, or when a payment is in another currency.
 */
export const uncovered = (
  fee: DealFee | undefined,
  payments: readonly Payment[],
): Money | null => {
  const counted = payments.filter(({ status }) => status !== 'cancelled');
  if (!fee || counted.some(({ currency }) => currency !== fee.currency)) {
    return null;
  }
  const planned = counted.reduce((sum, { amount }) => sum + amount, 0);
  return { amount: fee.amount - planned, currency: fee.currency };
};

/** The currency someone most likely means next: the one they used last. */
export const lastCurrency = (
  fees: readonly DealFee[],
  payments: readonly Payment[],
): string => payments.at(-1)?.currency ?? fees.at(-1)?.currency ?? 'INR';

// --- Deliverables ------------------------------------------------------------------

export const isLateDeliverable = (
  { status, dueDay }: Pick<Deliverable, 'status' | 'dueDay'>,
  today: string,
): boolean => status !== 'delivered' && isPast(dueDay, today);

export const withDeliverableStatus = (
  deliverable: Pick<Deliverable, 'deliveredDay'>,
  status: DeliverableStatus,
  today: string,
): Pick<Deliverable, 'status' | 'deliveredDay'> => ({
  status,
  deliveredDay:
    status === 'delivered' ? (deliverable.deliveredDay ?? today) : null,
});

/** The chosen script, or else the project's: an approved one before a draft. */
export const scriptOf = (
  { scriptId, projectId }: Pick<Deliverable, 'scriptId' | 'projectId'>,
  scripts: readonly Script[],
): Script | undefined => {
  const chosen = scripts.find(({ id }) => id === scriptId);
  if (chosen || !projectId) return chosen;
  const own = scripts.filter((script) => script.projectId === projectId);
  return own.find(({ status }) => status === 'approved') ?? own[0];
};

const joined = (deal: Deal, deliverable: Deliverable): string =>
  `${deal.brand}: ${deliverable.title}`;

/** What a project for this deliverable starts with. The creator edits it first. */
export const projectFor = (
  deal: Deal,
  deliverable: Deliverable,
  usualPlatform: ProjectFields['platform'],
): ProjectFields => ({
  title: joined(deal, deliverable).slice(0, projectLimits.title),
  // The project page names the deal itself, with a link.
  description: '',
  platform: deliverable.platform ?? usualPlatform,
  contentType: 'talking_head',
  originalIdea: [deliverable.title, deliverable.details, deal.brief]
    .map((part) => part.trim())
    .filter(Boolean)
    .join('\n\n')
    .slice(0, projectLimits.idea),
  notes: '',
});

/** The same for every press, tab and device, so one deliverable makes one. */
export const originOf = (deliverable: Pick<Deliverable, 'id'>): string =>
  `deal:${deliverable.id}`;

/** The due day as an entry in the calendar. */
export const entryFor = (deal: Deal, deliverable: Deliverable): PlanEntry =>
  newEntry({
    id: originOf(deliverable),
    title: joined(deal, deliverable),
    day: deliverable.dueDay,
    platform: deliverable.platform,
    projectId: deliverable.projectId,
    scriptId: deliverable.scriptId,
  });

// --- What is due -------------------------------------------------------------------

export interface DueItem {
  key: string;
  dealId: string;
  brand: string;
  kind: 'deliverable' | 'payment' | 'step';
  day: string;
  isLate: boolean;
  text: string;
  /** Only for payments. */
  money?: Money;
}

export const dueWithin = 14;

/**
 * Everything with a day up to two weeks from now, what is late first. Deals that
 * are over have nothing left to do, but money can still be on its way.
 */
export const dueItems = (
  {
    deals,
    deliverables,
    payments,
  }: {
    deals: readonly Deal[];
    deliverables: readonly Deliverable[];
    payments: readonly Payment[];
  },
  today: string,
  within: number = dueWithin,
): DueItem[] => {
  const last = addDays(today, within);
  const byId = new Map(deals.map((deal) => [deal.id, deal]));
  const items: DueItem[] = [];
  const put = (
    dealId: string,
    day: string | null,
    item: Pick<DueItem, 'key' | 'kind' | 'text' | 'money'>,
  ): void => {
    const deal = byId.get(dealId);
    if (!deal || !day || day > last) return;
    if (isOver(deal.stage) && item.kind !== 'payment') return;
    const { brand } = deal;
    items.push({ ...item, dealId, brand, day, isLate: day < today });
  };
  for (const deal of deals) {
    put(deal.id, deal.nextDay, {
      key: `step-${deal.id}`,
      kind: 'step',
      text: deal.nextStep.trim() || 'Next step',
    });
  }
  for (const { id, dealId, dueDay, status, title } of deliverables) {
    if (status === 'delivered') continue;
    put(dealId, dueDay, { key: id, kind: 'deliverable', text: title });
  }
  for (const payment of payments) {
    if (!isOpen(payment)) continue;
    const { id, dealId, dueDay, label, amount, currency } = payment;
    put(dealId, dueDay, {
      key: id,
      kind: 'payment',
      text: label.trim() || 'Payment',
      money: { amount, currency },
    });
  }
  return items.sort(
    (a, b) =>
      a.day.localeCompare(b.day) ||
      a.brand.localeCompare(b.brand) ||
      a.key.localeCompare(b.key),
  );
};
