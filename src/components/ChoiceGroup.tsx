interface ChoiceGroupProps<TValue extends string | number> {
  label: string;
  /** Hides the label from view when the heading above already says it. */
  labelHidden?: boolean;
  values: readonly TValue[];
  selectedValue: TValue | undefined;
  disabled?: boolean;
  formatValue?: (value: TValue) => string;
  onChange: (value: TValue) => void;
}

/** Pick one of a few short options. */
export function ChoiceGroup<TValue extends string | number>({
  label,
  labelHidden = false,
  values,
  selectedValue,
  disabled = false,
  formatValue,
  onChange,
}: ChoiceGroupProps<TValue>) {
  return (
    <fieldset className="min-w-0" disabled={disabled}>
      <legend
        className={
          labelHidden ? 'sr-only' : 'mb-2 text-sm font-medium text-secondary'
        }
      >
        {label}
      </legend>
      <div className="flex flex-wrap gap-2">
        {values.map((value) => {
          const isSelected = value === selectedValue;

          return (
            <button
              key={value}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onChange(value)}
              className={`min-h-11 rounded-full border px-3.5 text-sm transition active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber disabled:cursor-not-allowed disabled:opacity-60 ${
                isSelected
                  ? 'border-amber bg-amber font-semibold text-bg'
                  : 'border-white/10 text-secondary hover:border-cyan/50 hover:text-cyan'
              }`}
            >
              {formatValue ? formatValue(value) : value}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
