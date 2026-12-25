import { useState, type FormEvent } from 'react';

import { stageHints, stageLabels } from '../../data/deals';
import {
  dealLimits,
  dealStages,
  type Deal,
  type DealStage,
} from '../../types/deals';
import { createId } from '../../utils/localStore';
import { field, primaryButton, quietButton } from '../styles';
import { DayInput } from '../ui/DayInput';
import { Dialog } from '../ui/Dialog';
import { Field } from '../ui/Field';
import { SelectField } from '../ui/SelectField';

const emptyDeal = (): Deal => {
  const now = new Date().toISOString();
  return {
    id: createId(),
    brand: '',
    title: '',
    stage: 'lead',
    contactId: null,
    brief: '',
    notes: '',
    nextStep: '',
    nextDay: null,
    startDay: null,
    endDay: null,
    createdAt: now,
    updatedAt: now,
  };
};

/** Makes a deal, or changes the basics of one. */
export function DealDialog({
  deal,
  onSave,
  onClose,
}: {
  deal?: Deal;
  /** False keeps the form open. */
  onSave: (deal: Deal) => Promise<boolean>;
  onClose: () => void;
}) {
  // The id is made once, so pressing twice still makes one deal.
  const [draft, setDraft] = useState<Deal>(() => deal ?? emptyDeal());
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const set = (change: Partial<Deal>): void =>
    setDraft((current) => ({ ...current, ...change }));

  const brandProblem = draft.brand.trim() ? '' : 'Which brand is it?';
  const dayProblem =
    draft.startDay && draft.endDay && draft.endDay < draft.startDay
      ? 'The last day is before the first.'
      : '';

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    setChecked(true);
    if (brandProblem || dayProblem || saving) return;
    setSaving(true);
    const saved = await onSave({
      ...draft,
      brand: draft.brand.trim(),
      title: draft.title.trim(),
    });
    if (!saved) setSaving(false);
  };

  return (
    <Dialog title={deal ? 'Edit the deal' : 'New deal'} onClose={onClose}>
      <form
        noValidate
        onSubmit={(event) => void submit(event)}
        className="space-y-5 pt-1"
      >
        <Field label="Brand" error={checked ? brandProblem : ''}>
          {(control) => (
            <input
              {...control}
              type="text"
              value={draft.brand}
              maxLength={dealLimits.brand}
              onChange={(event) => set({ brand: event.target.value })}
              className={field}
            />
          )}
        </Field>
        <Field label="What it is about" optional>
          {(control) => (
            <input
              {...control}
              type="text"
              value={draft.title}
              maxLength={dealLimits.title}
              placeholder="Diwali launch, two Reels"
              onChange={(event) => set({ title: event.target.value })}
              className={field}
            />
          )}
        </Field>
        <SelectField<DealStage>
          label="Stage"
          hint={stageHints[draft.stage]}
          value={draft.stage}
          options={dealStages}
          formatValue={(stage) => stageLabels[stage]}
          onChange={(stage) => stage && set({ stage })}
        />
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Campaign starts" optional>
            {(control) => (
              <DayInput
                {...control}
                value={draft.startDay ?? ''}
                onChange={(day) => set({ startDay: day || null })}
                className={field}
              />
            )}
          </Field>
          <Field label="Campaign ends" optional error={dayProblem}>
            {(control) => (
              <DayInput
                {...control}
                value={draft.endDay ?? ''}
                onChange={(day) => set({ endDay: day || null })}
                className={field}
              />
            )}
          </Field>
        </div>
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" onClick={onClose} className={quietButton}>
            Cancel
          </button>
          <button type="submit" disabled={saving} className={primaryButton}>
            {saving ? 'Saving…' : deal ? 'Save changes' : 'Create deal'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
