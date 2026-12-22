import { creatorLabels, nicheExamples } from '../../data/creators';
import {
  creatorTypes,
  maxNicheLength,
  type CreatorType,
} from '../../types/creator';
import { ChoiceGroup } from '../ChoiceGroup';
import { field } from '../styles';
import { Field } from '../ui/Field';

interface TypePickerProps {
  type: CreatorType | null;
  niche: string;
  nicheError?: string;
  onChange: (change: { creator_type?: CreatorType; niche?: string }) => void;
}

/** What someone makes: a kind of video, and the topic in their own words. */
export function TypePicker({
  type,
  niche,
  nicheError,
  onChange,
}: TypePickerProps) {
  return (
    <>
      <ChoiceGroup
        label="What kind of videos do you make?"
        values={creatorTypes}
        selectedValue={type ?? undefined}
        formatValue={(value) => creatorLabels[value]}
        onChange={(creator_type) => onChange({ creator_type })}
      />
      <Field
        label="Your main topic"
        optional={type !== 'other'}
        hint="The more exact, the better the ideas fit."
        error={nicheError}
      >
        {(control) => (
          <input
            {...control}
            type="text"
            value={niche}
            maxLength={maxNicheLength}
            placeholder={
              type ? `e.g. ${nicheExamples[type][0].toLowerCase()}` : undefined
            }
            onChange={(event) => onChange({ niche: event.target.value })}
            className={field}
          />
        )}
      </Field>
    </>
  );
}
