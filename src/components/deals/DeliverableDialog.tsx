import { useState, type FormEvent } from 'react';

import { dealLimits, type Deliverable } from '../../types/deals';
import { platforms, type Platform } from '../../types/hooks';
import { isWebLink } from '../../utils/mediaKit';
import { field, primaryButton, quietButton, textArea } from '../styles';
import { DayInput } from '../ui/DayInput';
import { Dialog } from '../ui/Dialog';
import { Field } from '../ui/Field';
import { SelectField } from '../ui/SelectField';

/** One thing the brand gets. */
export function DeliverableDialog({
  deliverable,
  isNew,
  onSave,
  onClose,
}: {
  deliverable: Deliverable;
  isNew: boolean;
  onSave: (deliverable: Deliverable) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(deliverable);
  const [checked, setChecked] = useState(false);
  const set = (change: Partial<Deliverable>): void =>
    setDraft((current) => ({ ...current, ...change }));
  const titleProblem = draft.title.trim() ? '' : 'What does the brand get?';
  const linkProblem =
    !draft.link.trim() || isWebLink(draft.link)
      ? ''
      : 'A link starts with https://';

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    setChecked(true);
    if (titleProblem || linkProblem) return;
    onSave({
      ...draft,
      title: draft.title.trim(),
      details: draft.details.trim(),
      link: draft.link.trim(),
    });
  };

  return (
    <Dialog
      title={isNew ? 'New deliverable' : 'Edit the deliverable'}
      onClose={onClose}
    >
      <form noValidate onSubmit={submit} className="space-y-5 pt-1">
        <Field label="What you deliver" error={checked ? titleProblem : ''}>
          {(control) => (
            <input
              {...control}
              type="text"
              value={draft.title}
              maxLength={dealLimits.title}
              placeholder="One Reel about the masala box"
              onChange={(event) => set({ title: event.target.value })}
              className={field}
            />
          )}
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <SelectField<Platform>
            label="Platform"
            value={draft.platform ?? ''}
            options={platforms}
            emptyLabel="Something else"
            onChange={(platform) => set({ platform: platform || null })}
          />
          <Field label="Due" optional>
            {(control) => (
              <DayInput
                {...control}
                value={draft.dueDay ?? ''}
                onChange={(day) => set({ dueDay: day || null })}
                className={field}
              />
            )}
          </Field>
        </div>
        <Field
          label="What the brand asked for"
          optional
          count={{ length: draft.details.length, max: dealLimits.details }}
        >
          {(control) => (
            <textarea
              {...control}
              rows={3}
              value={draft.details}
              maxLength={dealLimits.details}
              placeholder="Length, must-say lines, hashtags, number of changes"
              onChange={(event) => set({ details: event.target.value })}
              className={textArea}
            />
          )}
        </Field>
        <Field
          label="Link to the post"
          optional
          error={checked ? linkProblem : ''}
        >
          {(control) => (
            <input
              {...control}
              type="url"
              inputMode="url"
              value={draft.link}
              maxLength={dealLimits.link}
              placeholder="https://"
              onChange={(event) => set({ link: event.target.value })}
              className={field}
            />
          )}
        </Field>
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" onClick={onClose} className={quietButton}>
            Cancel
          </button>
          <button type="submit" className={primaryButton}>
            {isNew ? 'Add deliverable' : 'Save changes'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
