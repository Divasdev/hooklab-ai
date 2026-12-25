import { useState, type InputHTMLAttributes } from 'react';

import { isDay } from '../../utils/dates';

type DayInputProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'type' | 'value' | 'onChange'
> & {
  /** "2026-12-22", or "" for no day. */
  value: string;
  onChange: (day: string) => void;
};

/**
 * A date field that can be typed in. On the way to 2026 the year is 0002 and
 * 0020, and those must neither be used nor put back to what was there before.
 */
export function DayInput({ value, onChange, ...input }: DayInputProps) {
  const [typed, setTyped] = useState(value);
  const [from, setFrom] = useState(value);
  if (value !== from) {
    setFrom(value);
    setTyped(value);
  }
  return (
    <input
      {...input}
      type="date"
      value={typed}
      onBlur={({ target }) => {
        // Half a date reads as "", and React would leave the half standing.
        if (target.validity.badInput) target.value = value;
        setTyped(value);
      }}
      onChange={({ target }) => {
        setTyped(target.value);
        // "31/02" or a date being typed: not the same as clearing it.
        if (target.validity.badInput) return;
        const isUsable =
          target.value === '' ? !input.required : isDay(target.value);
        if (isUsable && target.value !== value) onChange(target.value);
      }}
    />
  );
}
