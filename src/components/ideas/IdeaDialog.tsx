import { ChevronDown } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';

import { goalLabels } from '../../data/scripts';
import { effortLabels } from '../../data/studio';
import { languages, platforms } from '../../types/hooks';
import {
  efforts,
  purposes,
  studioLimits,
  type VideoIdea,
} from '../../types/studio';
import type { IdeaFields } from '../../utils/ideas';
import { Reveal } from '../Reveal';
import { field, primaryButton, quietButton, textArea } from '../styles';
import { Dialog } from '../ui/Dialog';
import { Field } from '../ui/Field';
import { SelectField } from '../ui/SelectField';

interface IdeaDialogProps {
  /** Given, the form changes this idea instead of making one. */
  idea?: VideoIdea;
  onSave: (fields: IdeaFields) => void;
  onClose: () => void;
}

const maxShots = 8;
const blank: IdeaFields = {
  title: '',
  angle: '',
  hook: '',
  format: 'Short video',
  shots: [],
  effort: 'medium',
};

/** An idea in the creator's own words. Only the title has to be there. */
export function IdeaDialog({ idea, onSave, onClose }: IdeaDialogProps) {
  const [fields, setFields] = useState<IdeaFields>({ ...blank, ...idea });
  const [shots, setShots] = useState(() => (idea?.shots ?? []).join('\n'));
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const moreId = useId();
  const set = (change: Partial<IdeaFields>): void =>
    setFields((current) => ({ ...current, ...change }));

  const save = (event: FormEvent): void => {
    event.preventDefault();
    if (!fields.title.trim()) {
      setError('Give the idea a name, so you can find it again.');
      return;
    }
    onSave({
      ...fields,
      title: fields.title.trim(),
      format: fields.format.trim() || blank.format,
      shots: shots
        .split('\n')
        .map((shot) => shot.trim().slice(0, 200))
        .filter(Boolean)
        .slice(0, maxShots),
    });
  };

  return (
    <Dialog title={idea ? 'Edit idea' : 'Your own idea'} onClose={onClose}>
      <form noValidate onSubmit={save} className="space-y-5 pt-1">
        <Field label="Idea" error={error}>
          {(control) => (
            <input
              {...control}
              type="text"
              value={fields.title}
              maxLength={studioLimits.title}
              placeholder="Jaipur in one weekend with one bag"
              onChange={(event) => {
                set({ title: event.target.value });
                setError('');
              }}
              className={field}
            />
          )}
        </Field>
        <Field
          label="What makes it worth watching"
          optional
          count={{ length: fields.angle.length, max: 400 }}
        >
          {(control) => (
            <textarea
              {...control}
              rows={3}
              value={fields.angle}
              maxLength={400}
              onChange={(event) => set({ angle: event.target.value })}
              className={textArea}
            />
          )}
        </Field>
        <Field
          label="First line"
          optional
          count={{ length: fields.hook.length, max: 300 }}
        >
          {(control) => (
            <textarea
              {...control}
              rows={2}
              value={fields.hook}
              maxLength={300}
              onChange={(event) => set({ hook: event.target.value })}
              className={textArea}
            />
          )}
        </Field>
        <Field
          label="Real details"
          optional
          hint="Prices, places, names, what happened. Hooks and scripts may say these as facts."
          count={{
            length: (fields.facts ?? '').length,
            max: studioLimits.facts,
          }}
        >
          {(control) => (
            <textarea
              {...control}
              rows={3}
              value={fields.facts ?? ''}
              maxLength={studioLimits.facts}
              onChange={(event) =>
                set({ facts: event.target.value || undefined })
              }
              className={textArea}
            />
          )}
        </Field>
        <div>
          <button
            type="button"
            aria-expanded={open}
            aria-controls={moreId}
            onClick={() => setOpen((value) => !value)}
            className={`${quietButton} -mx-2`}
          >
            Shots, goal, series and platform
            <ChevronDown
              size={16}
              aria-hidden="true"
              className={`transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
            />
          </button>
          <Reveal open={open} id={moreId}>
            <div className="space-y-5 px-0.5 pb-1 pt-3">
              <Field label="Shots to film, one per line" optional>
                {(control) => (
                  <textarea
                    {...control}
                    rows={4}
                    value={shots}
                    maxLength={1600}
                    onChange={(event) => setShots(event.target.value)}
                    className={textArea}
                  />
                )}
              </Field>
              <div className="grid gap-5 sm:grid-cols-2">
                <SelectField
                  label="Effort"
                  value={fields.effort}
                  options={efforts}
                  formatValue={(value) => effortLabels[value]}
                  onChange={(effort) => effort && set({ effort })}
                />
                <SelectField
                  label="Goal"
                  value={fields.goal ?? ''}
                  options={purposes}
                  formatValue={(value) => goalLabels[value]}
                  emptyLabel="Not decided"
                  onChange={(goal) => set({ goal: goal || undefined })}
                />
                <SelectField
                  label="Platform"
                  value={fields.platform ?? ''}
                  options={platforms}
                  emptyLabel="My usual one"
                  onChange={(platform) =>
                    set({ platform: platform || undefined })
                  }
                />
                <SelectField
                  label="Language"
                  value={fields.language ?? ''}
                  options={languages}
                  emptyLabel="My usual one"
                  onChange={(language) =>
                    set({ language: language || undefined })
                  }
                />
                <Field label="Kind of video" optional>
                  {(control) => (
                    <input
                      {...control}
                      type="text"
                      value={fields.format}
                      maxLength={40}
                      onChange={(event) => set({ format: event.target.value })}
                      className={field}
                    />
                  )}
                </Field>
                <Field label="Series" optional>
                  {(control) => (
                    <input
                      {...control}
                      type="text"
                      value={fields.series ?? ''}
                      maxLength={studioLimits.series}
                      onChange={(event) =>
                        set({ series: event.target.value || undefined })
                      }
                      className={field}
                    />
                  )}
                </Field>
              </div>
            </div>
          </Reveal>
        </div>
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" onClick={onClose} className={quietButton}>
            Cancel
          </button>
          <button type="submit" className={primaryButton}>
            Save idea
          </button>
        </div>
      </form>
    </Dialog>
  );
}
