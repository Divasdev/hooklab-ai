import { useState, type FormEvent } from 'react';

import { paymentLabels } from '../../data/deals';
import {
  dealLimits,
  paymentStatuses,
  type Payment,
  type PaymentStatus,
} from '../../types/deals';
import { withPaymentStatus } from '../../utils/deals';
import { amountText, moneyOf } from '../../utils/money';
import { field, primaryButton, quietButton } from '../styles';
import { DayInput } from '../ui/DayInput';
import { Dialog } from '../ui/Dialog';
import { Field } from '../ui/Field';
import { SelectField } from '../ui/SelectField';
import { AmountFields } from './AmountFields';

/** Notes one payment. Nothing is sent and no money moves. */
export function PaymentDialog({
  payment,
  isNew,
  today,
  onSave,
  onClose,
}: {
  /** For a new one, an amount of 0 means that it isn't known yet. */
  payment: Payment;
  isNew: boolean;
  today: string;
  onSave: (payment: Payment) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(payment);
  const [amount, setAmount] = useState({
    text: payment.amount > 0 ? amountText(payment) : '',
    currency: payment.currency,
  });
  const [checked, setChecked] = useState(false);
  const set = (change: Partial<Payment>): void =>
    setDraft((current) => ({ ...current, ...change }));

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    setChecked(true);
    const money = moneyOf(amount);
    if (!money) return;
    onSave({
      ...draft,
      ...money,
      label: draft.label.trim(),
      invoiceNumber: draft.invoiceNumber.trim(),
    });
  };

  return (
    <Dialog
      title={isNew ? 'New payment' : 'Edit the payment'}
      onClose={onClose}
    >
      <form noValidate onSubmit={submit} className="space-y-5 pt-1">
        <AmountFields draft={amount} checked={checked} onChange={setAmount} />
        <Field label="What it is for" optional>
          {(control) => (
            <input
              {...control}
              type="text"
              value={draft.label}
              maxLength={dealLimits.label}
              placeholder="First half, on signing"
              onChange={(event) => set({ label: event.target.value })}
              className={field}
            />
          )}
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field
            label="Due"
            optional
            hint="From the day after, it counts as late."
          >
            {(control) => (
              <DayInput
                {...control}
                value={draft.dueDay ?? ''}
                onChange={(day) => set({ dueDay: day || null })}
                className={field}
              />
            )}
          </Field>
          <SelectField<PaymentStatus>
            label="Status"
            value={draft.status}
            options={paymentStatuses}
            formatValue={(status) => paymentLabels[status]}
            onChange={(status) =>
              status && set(withPaymentStatus(draft, status, today))
            }
          />
          {draft.status === 'invoiced' || draft.invoicedDay ? (
            <Field label="Invoice sent on">
              {(control) => (
                <DayInput
                  {...control}
                  required={draft.status === 'invoiced'}
                  value={draft.invoicedDay ?? ''}
                  onChange={(day) => set({ invoicedDay: day || null })}
                  className={field}
                />
              )}
            </Field>
          ) : null}
          {draft.status === 'paid' ? (
            <Field label="Paid on">
              {(control) => (
                <DayInput
                  {...control}
                  required
                  value={draft.paidDay ?? ''}
                  onChange={(day) => set({ paidDay: day })}
                  className={field}
                />
              )}
            </Field>
          ) : null}
          {draft.status === 'expected' ? null : (
            <Field label="Invoice number" optional>
              {(control) => (
                <input
                  {...control}
                  type="text"
                  value={draft.invoiceNumber}
                  maxLength={dealLimits.invoiceNumber}
                  onChange={(event) =>
                    set({ invoiceNumber: event.target.value })
                  }
                  className={field}
                />
              )}
            </Field>
          )}
        </div>
        <p className="text-xs leading-5 text-secondary">
          This is a note for you. HookLab doesn't send invoices or move money.
        </p>
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" onClick={onClose} className={quietButton}>
            Cancel
          </button>
          <button type="submit" className={primaryButton}>
            {isNew ? 'Add payment' : 'Save changes'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
