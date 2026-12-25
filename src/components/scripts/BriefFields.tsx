import { ChevronDown } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';

import { contentTypeLabels } from '../../data/projects';
import { goalLabels } from '../../data/scripts';
import { languages, platforms, tones } from '../../types/hooks';
import { contentTypes } from '../../types/projects';
import {
  scriptLengths,
  scriptLimits,
  type ScriptBrief,
  type ScriptContent,
} from '../../types/scripts';
import { purposes } from '../../types/studio';
import { ChoiceGroup } from '../ChoiceGroup';
import { Reveal } from '../Reveal';
import { field, quietButton, textArea } from '../styles';
import { Field } from '../ui/Field';
import { GrowingText } from '../ui/GrowingText';
import { SelectField } from '../ui/SelectField';

export type BriefChange = Partial<
  Pick<ScriptContent, 'platform' | 'language' | 'seconds'>
> & { brief?: Partial<ScriptBrief> };

interface BriefFieldsProps {
  value: Pick<ScriptContent, 'platform' | 'language' | 'seconds' | 'brief'>;
  disabled?: boolean;
  onChange: (change: BriefChange) => void;
  /** Shown under the idea, such as a figure to check. */
  ideaNote?: ReactNode;
  /** Shown under the opening line, such as the project's final hook. */
  hookNote?: ReactNode;
}

/** What a script is written from. Used before it exists and next to it. */
export function BriefFields({
  value,
  disabled = false,
  onChange,
  ideaNote,
  hookNote,
}: BriefFieldsProps) {
  const [open, setOpen] = useState(false);
  const moreId = useId();
  const { brief } = value;
  const set = (change: Partial<ScriptBrief>): void =>
    onChange({ brief: change });

  return (
    <fieldset disabled={disabled} className="min-w-0 space-y-6">
      <legend className="sr-only">What the script is written from</legend>
      <div>
        <Field
          label="What is the video about?"
          count={{ length: brief.idea.length, max: scriptLimits.idea }}
        >
          {(control) => (
            <GrowingText
              {...control}
              value={brief.idea}
              maxLength={scriptLimits.idea}
              placeholder="Two days in Jaipur by train, with what it really cost"
              onChange={(event) => set({ idea: event.target.value })}
              className={`${textArea} min-h-24 text-base`}
            />
          )}
        </Field>
        {ideaNote}
      </div>
      <Field
        label="Real details it may use"
        optional
        hint="Prices, places, results, what happened. The script leaves a blank for anything you don't give."
        count={{ length: brief.facts.length, max: scriptLimits.facts }}
      >
        {(control) => (
          <GrowingText
            {...control}
            value={brief.facts}
            maxLength={scriptLimits.facts}
            placeholder="Hostel ₹450 a night. Missed the first bus at Sindhi Camp."
            onChange={(event) => set({ facts: event.target.value })}
            className={`${textArea} min-h-20`}
          />
        )}
      </Field>
      <div>
        <Field
          label="Opening line"
          optional
          hint="Used word for word. Leave it empty and the script finds its own."
        >
          {(control) => (
            <GrowingText
              {...control}
              value={brief.hook}
              maxLength={scriptLimits.hook}
              onChange={(event) => set({ hook: event.target.value })}
              className={textArea}
            />
          )}
        </Field>
        {hookNote}
      </div>

      <ChoiceGroup
        label="Length"
        values={scriptLengths}
        selectedValue={value.seconds}
        disabled={disabled}
        formatValue={(seconds) => `${seconds} s`}
        onChange={(seconds) => onChange({ seconds })}
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <SelectField
          label="Platform"
          value={value.platform}
          options={platforms}
          onChange={(platform) => platform && onChange({ platform })}
        />
        <SelectField
          label="Language"
          value={value.language}
          options={languages}
          onChange={(language) => language && onChange({ language })}
        />
      </div>

      <div>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={moreId}
          onClick={() => setOpen((current) => !current)}
          className={`${quietButton} -mx-2 text-left`}
        >
          Format, tone, viewers and call to action
          <ChevronDown
            size={16}
            aria-hidden="true"
            className={`transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
          />
        </button>
        <Reveal open={open} id={moreId}>
          <div className="grid gap-5 px-0.5 pb-1 pt-3 sm:grid-cols-2">
            <SelectField
              label="Format"
              value={brief.format}
              options={contentTypes}
              formatValue={(format) => contentTypeLabels[format]}
              onChange={(format) => format && set({ format })}
            />
            <SelectField
              label="Tone"
              value={brief.tone}
              options={tones}
              onChange={(tone) => tone && set({ tone })}
            />
            <SelectField
              label="The video should"
              value={brief.goal}
              options={purposes}
              formatValue={(goal) => goalLabels[goal]}
              onChange={(goal) => goal && set({ goal })}
            />
            <Field label="Who watches" optional>
              {(control) => (
                <input
                  {...control}
                  type="text"
                  value={brief.audience}
                  maxLength={scriptLimits.audience}
                  placeholder="Students planning a first trip"
                  onChange={(event) => set({ audience: event.target.value })}
                  className={field}
                />
              )}
            </Field>
            <div className="sm:col-span-2">
              <Field
                label="Call to action"
                optional
                hint="Empty means the script doesn't ask for anything."
              >
                {(control) => (
                  <input
                    {...control}
                    type="text"
                    value={brief.cta}
                    maxLength={scriptLimits.cta}
                    placeholder="Save this for your next long weekend"
                    onChange={(event) => set({ cta: event.target.value })}
                    className={field}
                  />
                )}
              </Field>
            </div>
          </div>
        </Reveal>
      </div>
    </fieldset>
  );
}
