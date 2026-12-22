import { field } from '../styles';
import { Field } from './Field';

interface SelectFieldProps<T extends string> {
  label: string;
  hint?: string;
  value: T | '';
  options: readonly T[];
  formatValue?: (value: T) => string;
  /** A first choice that means "none of these". */
  emptyLabel?: string;
  onChange: (value: T | '') => void;
}

export function SelectField<T extends string>({
  label,
  hint,
  value,
  options,
  formatValue,
  emptyLabel,
  onChange,
}: SelectFieldProps<T>) {
  return (
    <Field label={label} hint={hint}>
      {(control) => (
        <select
          {...control}
          value={value}
          onChange={(event) => onChange(event.target.value as T | '')}
          className={field}
        >
          {emptyLabel === undefined ? null : (
            <option value="">{emptyLabel}</option>
          )}
          {options.map((option) => (
            <option key={option} value={option}>
              {formatValue ? formatValue(option) : option}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}
