import { useAutosave } from '../../hooks/useAutosave';
import { dealLimits, type Deal } from '../../types/deals';
import { field, quietButton } from '../styles';
import { DayInput } from '../ui/DayInput';
import { Field } from '../ui/Field';

/** What to do next in this deal, and by when. Saves itself. */
export function NextStep({
  deal,
  onSave,
}: {
  deal: Deal;
  onSave: (change: Partial<Deal>) => Promise<void>;
}) {
  const { text, state, change, flush } = useAutosave(
    deal.nextStep,
    (nextStep) => onSave({ nextStep }),
  );
  const day = useAutosave(deal.nextDay ?? '', (nextDay) =>
    onSave({ nextDay: nextDay || null }),
  );
  const failed = state === 'failed' || day.state === 'failed';
  return (
    <div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
        <Field label="Next step">
          {(control) => (
            <input
              {...control}
              type="text"
              value={text}
              maxLength={dealLimits.nextStep}
              placeholder="Send three ideas"
              onChange={(event) => change(event.target.value)}
              onBlur={() => void flush()}
              className={field}
            />
          )}
        </Field>
        <Field label="Next step by">
          {(control) => (
            <DayInput
              {...control}
              value={day.text}
              onChange={(value) => {
                day.change(value);
                void day.flush();
              }}
              className={field}
            />
          )}
        </Field>
      </div>
      <div role="status" className="text-xs text-secondary">
        {failed ? (
          <span className="text-amber">
            Not saved.
            <button
              type="button"
              onClick={() => {
                void flush();
                void day.flush();
              }}
              className={`${quietButton} ml-1 text-xs text-primary underline underline-offset-4`}
            >
              Save again
            </button>
          </span>
        ) : null}
      </div>
    </div>
  );
}
