import { useState, type FormEvent } from 'react';

import type { DealFee, Money } from '../../types/deals';
import { amountText, moneyOf } from '../../utils/money';
import { dangerButton, primaryButton, quietButton } from '../styles';
import { Dialog } from '../ui/Dialog';
import { AmountFields } from './AmountFields';

/** The whole fee of a deal, asked or agreed. */
export function FeeDialog({
  fee,
  currency,
  onSave,
  onRemove,
  onClose,
}: {
  fee?: DealFee;
  /** What a new fee starts with. */
  currency: string;
  onSave: (money: Money) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState({
    text: fee ? amountText(fee) : '',
    currency: fee?.currency ?? currency,
  });
  const [checked, setChecked] = useState(false);

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    setChecked(true);
    const money = moneyOf(draft);
    if (money) onSave(money);
  };

  return (
    <Dialog title="Fee for the whole deal" onClose={onClose}>
      <form noValidate onSubmit={submit} className="space-y-5 pt-1">
        <AmountFields draft={draft} checked={checked} onChange={setDraft} />
        <div className="flex flex-wrap justify-end gap-3">
          {fee ? (
            <button
              type="button"
              onClick={onRemove}
              className={`${dangerButton} mr-auto`}
            >
              Remove the fee
            </button>
          ) : null}
          <button type="button" onClick={onClose} className={quietButton}>
            Cancel
          </button>
          <button type="submit" className={primaryButton}>
            Save the fee
          </button>
        </div>
      </form>
    </Dialog>
  );
}
