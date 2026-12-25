import {
  currencies,
  currencyLabel,
  usualCurrencies,
} from '../../data/currencies';
import {
  amountMessage,
  formatMoney,
  readAmount,
  type AmountDraft,
} from '../../utils/money';
import { field } from '../styles';
import { Field } from '../ui/Field';

/** An amount and its currency. What was understood is shown right below it. */
export function AmountFields({
  draft,
  checked,
  onChange,
}: {
  draft: AmountDraft;
  /** True once someone tried to save: from then on problems are shown. */
  checked: boolean;
  onChange: (draft: AmountDraft) => void;
}) {
  const read = readAmount(draft.text, draft.currency);
  const problem = 'problem' in read ? read.problem : null;
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <Field
        label="Amount"
        error={
          problem && (checked || (problem !== 'empty' && problem !== 'zero'))
            ? amountMessage(problem, draft.currency)
            : ''
        }
        hint={
          'amount' in read
            ? formatMoney({ amount: read.amount, currency: draft.currency })
            : undefined
        }
      >
        {(control) => (
          <input
            {...control}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={draft.text}
            maxLength={30}
            onChange={(event) =>
              onChange({ ...draft, text: event.target.value })
            }
            className={`${field} tabular-nums`}
          />
        )}
      </Field>
      <Field label="Currency">
        {(control) => (
          <select
            {...control}
            value={draft.currency}
            onChange={(event) =>
              onChange({ ...draft, currency: event.target.value })
            }
            className={field}
          >
            <optgroup label="Often used">
              {usualCurrencies.map((currency) => (
                <option key={currency} value={currency}>
                  {currencyLabel(currency)}
                </option>
              ))}
            </optgroup>
            <optgroup label="All others">
              {currencies
                .filter((currency) => !usualCurrencies.includes(currency))
                .map((currency) => (
                  <option key={currency} value={currency}>
                    {currencyLabel(currency)}
                  </option>
                ))}
            </optgroup>
          </select>
        )}
      </Field>
    </div>
  );
}
