import { useState, type FormEvent } from 'react';

import { metricHints, metricLabels } from '../../data/results';
import {
  metrics,
  type DayNumbers,
  type Metric,
  type PostedVideo,
  type ResultsChange,
} from '../../types/results';
import { formatDay } from '../../utils/dates';
import { ageOf } from '../../utils/insights';
import {
  formatCount,
  hasNumbers,
  noNumbers,
  plural,
  rangeOf,
} from '../../utils/results';
import { readNumber } from '../../utils/resultsFile';
import { field, primaryButton, quietButton } from '../styles';
import { DayInput } from '../ui/DayInput';
import { Field } from '../ui/Field';

type Typed = Record<Metric, string>;

const typedFrom = (numbers: DayNumbers | undefined): Typed =>
  Object.fromEntries(
    metrics.map((metric) => [metric, numbers?.[metric]?.toString() ?? '']),
  ) as Typed;

interface NumbersFormProps {
  video: PostedVideo;
  /** The day that is corrected. Without one, numbers are added. */
  day?: string;
  today: string;
  onSave: (change: ResultsChange) => Promise<boolean>;
  onClose: () => void;
}

/** What the platform shows for one video on one day. Any of it may be empty. */
export function NumbersForm({
  video,
  day: corrected,
  today,
  onSave,
  onClose,
}: NumbersFormProps) {
  const numbersOf = (wanted: string): DayNumbers | undefined =>
    video.numbers.find((item) => item.day === wanted);
  const [day, setDay] = useState(corrected ?? today);
  const [typed, setTyped] = useState(() => typedFrom(numbersOf(day)));
  const [problems, setProblems] = useState<
    Partial<Record<Metric | 'day' | 'all', string>>
  >({});
  const [saving, setSaving] = useState(false);

  const chooseDay = (next: string): void => {
    setDay(next);
    setProblems({});
    // Saving replaces that day, so what is known about it has to be visible.
    const known = numbersOf(next);
    if (!known) return;
    const there = typedFrom(known);
    setTyped(
      (current) =>
        Object.fromEntries(
          metrics.map((metric) => [metric, current[metric] || there[metric]]),
        ) as Typed,
    );
  };

  const save = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    const found: typeof problems = {};
    const numbers: DayNumbers = {
      ...noNumbers,
      day,
      // Corrected by hand is typed, wherever it came from.
      source: 'typed',
    };
    for (const metric of metrics) {
      const value = readNumber(typed[metric], metric);
      const { min, max } = rangeOf(metric);
      if (value === undefined) {
        found[metric] = 'Write it as a number, such as 12,400 or 12.4K.';
      } else if (value !== null && (value < min || value > max)) {
        found[metric] =
          `Between ${formatCount(min)} and ${formatCount(max)}, please.`;
      } else numbers[metric] = value;
    }
    if (!day) found.day = 'Which day did you look at them?';
    else if (day < video.day) {
      found.day = `It was posted on ${formatDay(video.day)}.`;
    } else if (day > today) found.day = 'That day is still to come.';
    if (Object.keys(found).length === 0 && !hasNumbers(numbers)) {
      found.all = 'Fill in at least one number. The rest can stay empty.';
    }
    setProblems(found);
    if (Object.keys(found).length > 0) return;
    setSaving(true);
    const done = await onSave({
      numbers: [{ videoId: video.id, numbers }],
      ...(corrected && corrected !== day
        ? { dropNumbers: [{ videoId: video.id, day: corrected }] }
        : {}),
    });
    setSaving(false);
    if (done) onClose();
  };

  const views = readNumber(typed.views, 'views');
  const before = video.numbers
    .filter((item) => item.day < day && item.views !== null)
    .at(-1);
  const days = day ? ageOf(video, day) : -1;

  return (
    <form
      noValidate
      onSubmit={(event) => void save(event)}
      aria-label={
        corrected
          ? `Correct the numbers of ${formatDay(corrected)}`
          : 'Add numbers'
      }
      className="max-w-3xl space-y-4"
    >
      <div className="max-w-56">
        <Field
          label="Looked up on"
          error={problems.day}
          hint={days >= 0 ? `${plural(days, 'day')} after posting` : undefined}
        >
          {(control) => (
            <DayInput
              {...control}
              value={day}
              min={video.day}
              max={today}
              onChange={chooseDay}
              className={field}
            />
          )}
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-3 lg:grid-cols-4">
        {metrics.map((metric) => (
          <Field
            key={metric}
            label={metricLabels[metric]}
            hint={metricHints[metric]}
            error={problems[metric]}
          >
            {(control) => (
              <input
                {...control}
                type="text"
                inputMode={metric === 'followers' ? 'text' : 'decimal'}
                autoComplete="off"
                maxLength={24}
                value={typed[metric]}
                onChange={({ target: { value } }) => {
                  setTyped((current) => ({ ...current, [metric]: value }));
                  setProblems({});
                }}
                className={`${field} tabular-nums`}
              />
            )}
          </Field>
        ))}
      </div>
      {typeof views === 'number' && before?.views && views < before.views ? (
        <p className="text-sm leading-6 text-amber">
          That is fewer views than the {formatCount(before.views)} of{' '}
          {formatDay(before.day)}. Fine if it is right.
        </p>
      ) : null}
      {problems.all ? (
        <p role="alert" className="text-sm leading-6 text-amber">
          {problems.all}
        </p>
      ) : (
        <p className="text-sm leading-6 text-secondary">
          Leave empty what you don't know. Empty is not counted as zero.
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={saving} className={primaryButton}>
          Save numbers
        </button>
        <button type="button" onClick={onClose} className={quietButton}>
          Cancel
        </button>
      </div>
    </form>
  );
}
