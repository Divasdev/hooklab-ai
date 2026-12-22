interface MultiChoiceProps<T extends string> {
  label: string;
  hint?: string;
  values: readonly T[];
  selected: readonly T[];
  formatValue?: (value: T) => string;
  onChange: (selected: T[]) => void;
}

/** Pick any number. The order of picking is kept, so the first one leads. */
export function MultiChoice<T extends string>({
  label,
  hint,
  values,
  selected,
  formatValue,
  onChange,
}: MultiChoiceProps<T>) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-sm font-medium text-secondary">
        {label}
        {hint ? <span className="font-normal"> {hint}</span> : null}
      </legend>
      <div className="flex flex-wrap gap-2">
        {values.map((value) => {
          const isSelected = selected.includes(value);
          return (
            <button
              key={value}
              type="button"
              aria-pressed={isSelected}
              onClick={() =>
                onChange(
                  isSelected
                    ? selected.filter((item) => item !== value)
                    : [...selected, value],
                )
              }
              className={`min-h-11 rounded-full border px-3.5 text-sm transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber ${
                isSelected
                  ? 'border-amber bg-amber/15 font-semibold text-amber'
                  : 'border-white/15 text-secondary hover:border-cyan/50 hover:text-cyan'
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
