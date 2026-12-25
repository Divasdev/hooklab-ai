import {
  AlertCircle,
  Ban,
  CircleCheck,
  CircleDashed,
  MoreHorizontal,
  Pencil,
  Plus,
  Send,
  Trash2,
} from 'lucide-react';
import { useCallback, useState } from 'react';

import { moneyIsKept, paymentLabels } from '../../data/deals';
import type { Deals } from '../../hooks/useDeals';
import type { Deal, Money, Payment, PaymentStatus } from '../../types/deals';
import { formatDay } from '../../utils/dates';
import {
  isOpen,
  lastCurrency,
  paymentState,
  uncovered,
  withPaymentStatus,
} from '../../utils/deals';
import { createId } from '../../utils/localStore';
import { formatMoney } from '../../utils/money';
import { showToast } from '../../utils/toast';
import {
  plainIconButton,
  quietButton,
  secondaryButton,
  sectionTitle,
} from '../styles';
import { Menu } from '../ui/Menu';
import { DueDay } from './DueDay';
import { FeeDialog } from './FeeDialog';
import { PaymentDialog } from './PaymentDialog';

const stateIcons = {
  expected: CircleDashed,
  invoiced: Send,
  late: AlertCircle,
  paid: CircleCheck,
  cancelled: Ban,
} as const;

function PaymentRow({
  payment,
  today,
  onStatus,
  onEdit,
  onRemove,
}: {
  payment: Payment;
  today: string;
  onStatus: (status: PaymentStatus) => void;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const { status, label, dueDay, invoicedDay, paidDay, invoiceNumber } =
    payment;
  const state = paymentState(payment, today);
  const Icon = stateIcons[state];
  const amount = formatMoney(payment);
  const isWaiting = isOpen(payment);
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_2.75rem] items-start gap-x-3 py-3">
      <div className="min-w-0">
        <p className="flex flex-wrap items-baseline gap-x-3 text-sm leading-6">
          <span className="font-semibold tabular-nums text-primary">
            {amount}
          </span>
          {label ? (
            <span className="min-w-0 break-words text-secondary">{label}</span>
          ) : null}
        </p>
        <p className="mt-0.5 flex flex-wrap gap-x-4 text-xs leading-5 text-secondary">
          <span
            className={`inline-flex items-center gap-1.5 ${
              state === 'late' ? 'font-medium text-amber' : 'text-primary'
            }`}
          >
            <Icon size={14} aria-hidden="true" />
            {paymentLabels[state]}
          </span>
          {isWaiting && dueDay ? (
            <DueDay day={dueDay} today={today} isLate={false} />
          ) : null}
          {invoicedDay ? (
            <span>
              Invoice{invoiceNumber ? ` ${invoiceNumber}` : ''} sent{' '}
              {formatDay(invoicedDay)}
            </span>
          ) : null}
          {paidDay ? <span>Paid {formatDay(paidDay)}</span> : null}
        </p>
        {isWaiting ? (
          <div className="-mx-2 mt-1 flex flex-wrap">
            {status === 'expected' ? (
              <button
                type="button"
                aria-label={`Invoice sent for ${amount}`}
                onClick={() => onStatus('invoiced')}
                className={quietButton}
              >
                Invoice sent
              </button>
            ) : null}
            <button
              type="button"
              aria-label={`It was paid: ${amount}`}
              onClick={() => onStatus('paid')}
              className={quietButton}
            >
              It was paid
            </button>
          </div>
        ) : null}
      </div>
      <Menu
        label={`Actions for the payment of ${amount}`}
        buttonClassName={plainIconButton}
        items={[
          { label: 'Edit', Icon: Pencil, onSelect: onEdit },
          isWaiting && {
            label: 'Mark as cancelled',
            Icon: Ban,
            onSelect: () => onStatus('cancelled'),
          },
          {
            label: 'Remove',
            Icon: Trash2,
            tone: 'danger',
            onSelect: onRemove,
          },
        ]}
      >
        <MoreHorizontal size={18} aria-hidden="true" />
      </Menu>
    </li>
  );
}

/** The fee of a deal and its payments. */
export function MoneySection({
  deal,
  data,
  today,
}: {
  deal: Deal;
  data: Deals;
  today: string;
}) {
  const { fees, payments, workspace } = data;
  const fee = fees.items.find(({ id }) => id === deal.id);
  const own = payments.items
    .filter(({ dealId }) => dealId === deal.id)
    .sort((a, b) => (a.dueDay ?? '9999').localeCompare(b.dueDay ?? '9999'));
  const [editing, setEditing] = useState<{
    payment: Payment;
    isNew: boolean;
  } | null>(null);
  const [feeOpen, setFeeOpen] = useState(false);
  const closePayment = useCallback(() => setEditing(null), []);
  const closeFee = useCallback(() => setFeeOpen(false), []);

  const missing = uncovered(fee, own);
  const currency = fee?.currency ?? lastCurrency(fees.items, payments.items);
  const startPayment = (money: Money): void =>
    setEditing({
      isNew: true,
      payment: {
        id: createId(),
        dealId: deal.id,
        label: '',
        status: 'expected',
        dueDay: null,
        invoicedDay: null,
        paidDay: null,
        invoiceNumber: '',
        createdAt: new Date().toISOString(),
        ...money,
      },
    });
  const remove = (payment: Payment): void =>
    void payments.remove(payment).then((done) => {
      if (!done) return;
      showToast('The payment was removed.', {
        action: { label: 'Undo', run: () => void payments.add(payment) },
      });
    });
  const openOnes = own.filter(isOpen);

  // The database keeps the amounts back, so "nothing noted" would be a guess.
  if (!workspace.canSeeMoney) {
    return (
      <section aria-labelledby="deal-money">
        <h2 id="deal-money" className={sectionTitle}>
          Payments
        </h2>
        <p className="mt-1 max-w-[65ch] text-sm leading-6 text-secondary">
          {moneyIsKept}
        </p>
      </section>
    );
  }
  return (
    <section aria-labelledby="deal-money" className="min-w-0">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-x-4">
        <h2 id="deal-money" className={sectionTitle}>
          Payments
        </h2>
        <button
          type="button"
          onClick={() =>
            startPayment(
              missing && missing.amount > 0 ? missing : { amount: 0, currency },
            )
          }
          className={own.length > 0 ? quietButton : secondaryButton}
        >
          <Plus size={16} aria-hidden="true" />
          Add a payment
        </button>
      </div>
      <p className="max-w-[65ch] text-sm leading-6 text-secondary">
        {workspace.team
          ? 'Notes on what was agreed and paid, for admins and the owner of this team.'
          : 'Your own notes on what was agreed and paid.'}{' '}
        HookLab never moves money and sends nothing to the brand.
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-x-3 text-sm leading-6">
        {fee ? (
          <p className="text-primary">
            Fee: <span className="tabular-nums">{formatMoney(fee)}</span>
          </p>
        ) : null}
        <button
          type="button"
          onClick={() => setFeeOpen(true)}
          className={`${quietButton} ${fee ? '' : '-ml-2'}`}
        >
          {fee ? 'Change the fee' : 'Add the fee'}
        </button>
      </div>
      {missing && missing.amount !== 0 && own.length > 0 ? (
        <p className="text-sm leading-6 text-secondary">
          {missing.amount > 0
            ? `${formatMoney(missing)} of the fee has no payment yet.`
            : `The payments come to ${formatMoney({ ...missing, amount: -missing.amount })} more than the fee.`}
        </p>
      ) : null}
      {deal.stage === 'lost' && openOnes.length > 0 ? (
        <p className="mt-2 flex flex-wrap items-center gap-x-3 text-sm leading-6 text-secondary">
          This deal is lost, but{' '}
          {openOnes.length === 1
            ? 'one payment still counts'
            : `${openOnes.length} payments still count`}{' '}
          as money to come.
          <button
            type="button"
            onClick={() => {
              for (const payment of openOnes) {
                void payments.change(
                  payment.id,
                  withPaymentStatus(payment, 'cancelled', today),
                );
              }
            }}
            className={quietButton}
          >
            Mark as cancelled
          </button>
        </p>
      ) : null}

      {own.length > 0 ? (
        <ul className="mt-2 divide-y divide-white/10 border-y border-white/10">
          {own.map((payment) => (
            <PaymentRow
              key={payment.id}
              payment={payment}
              today={today}
              onStatus={(status) =>
                void payments.change(
                  payment.id,
                  withPaymentStatus(payment, status, today),
                )
              }
              onEdit={() => setEditing({ payment, isNew: false })}
              onRemove={() => remove(payment)}
            />
          ))}
        </ul>
      ) : null}

      {editing ? (
        <PaymentDialog
          payment={editing.payment}
          isNew={editing.isNew}
          today={today}
          onClose={closePayment}
          onSave={(payment) => {
            closePayment();
            if (editing.isNew) {
              void payments.add(payment);
              return;
            }
            void payments.change(payment.id, {
              label: payment.label,
              amount: payment.amount,
              currency: payment.currency,
              status: payment.status,
              dueDay: payment.dueDay,
              invoicedDay: payment.invoicedDay,
              paidDay: payment.paidDay,
              invoiceNumber: payment.invoiceNumber,
            });
          }}
        />
      ) : null}
      {feeOpen ? (
        <FeeDialog
          fee={fee}
          currency={currency}
          onClose={closeFee}
          onSave={(money) => {
            closeFee();
            void (fee
              ? fees.change(deal.id, money)
              : fees.add({ id: deal.id, ...money }));
          }}
          onRemove={() => {
            closeFee();
            if (fee) void fees.remove(fee);
          }}
        />
      ) : null}
    </section>
  );
}
