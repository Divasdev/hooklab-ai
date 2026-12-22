import { ArrowLeft } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';

import { ChoiceGroup } from '../components/ChoiceGroup';
import { Notice } from '../components/Notice';
import {
  field,
  fieldLabel,
  primaryButton,
  quietButton,
} from '../components/styles';
import { creatorLabels, goalLabels, nicheExamples } from '../data/creators';
import { useLocalStore } from '../hooks/useLocalStore';
import {
  creatorGoals,
  creatorTypes,
  maxNicheLength,
  type CreatorGoal,
  type CreatorType,
} from '../types/creator';
import {
  languages,
  platforms,
  type HookLanguage,
  type Platform,
} from '../types/hooks';
import { countEvent } from '../utils/appEvents';
import { readDraft, writeDraft } from '../utils/draft';
import { profileStore } from '../utils/workspace';

interface SetupProps {
  /** Chosen on the home page or a niche page, so the first step is done. */
  initialType?: CreatorType;
  onDone: (isNew: boolean) => void;
  onCancel?: () => void;
}

type Step = 1 | 2 | 3;

const titles: Record<Step, string> = {
  1: 'What kind of videos do you make?',
  2: 'What are they about?',
  3: 'Where do you post?',
};

const choice = (selected: boolean): string =>
  `min-h-12 rounded-full border px-4 text-base transition active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber ${
    selected
      ? 'border-amber bg-amber font-semibold text-bg'
      : 'border-white/15 text-primary hover:border-cyan/60 hover:text-cyan'
  }`;

/** The three questions everything else is based on. Asked once, one at a time. */
export function Setup({ initialType, onDone, onCancel }: SetupProps) {
  const existing = useLocalStore(profileStore);
  // Decided once: saving fills the store, and must not switch the form over.
  const [isNew] = useState(existing === null);
  const [draft] = useState(() => readDraft());
  const [type, setType] = useState<CreatorType | undefined>(
    existing?.type ?? initialType,
  );
  const [niche, setNiche] = useState(existing?.niche ?? draft.niche);
  const [platform, setPlatform] = useState<Platform>(
    existing?.platform ?? draft.platform,
  );
  const [language, setLanguage] = useState<HookLanguage>(
    existing?.language ?? draft.language,
  );
  const [goal, setGoal] = useState<CreatorGoal>(existing?.goal ?? 'grow');
  const [step, setStep] = useState<Step>(initialType ? 2 : 1);
  const [error, setError] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const nicheId = useId();

  const firstStep = useRef(true);
  useEffect(() => {
    if (firstStep.current) {
      firstStep.current = false;
      return;
    }
    // The question changed, so a screen reader should hear the new one.
    headingRef.current?.focus();
  }, [step]);

  const nicheMissing = type === 'other' && !niche.trim();

  const pickType = (next: CreatorType): void => {
    if (next !== type) setNiche('');
    setType(next);
    setError(null);
    if (isNew) setStep(2);
  };

  const save = (): void => {
    if (!type) {
      setError('Pick what you make first.');
      return;
    }
    if (nicheMissing) {
      setError('Write what your videos are about.');
      return;
    }
    profileStore.set({
      type,
      niche: niche.trim(),
      platform,
      language,
      goal,
    });
    writeDraft({ ...readDraft(), platform, language, niche: '' });
    if (isNew) countEvent('setup_done', type);
    onDone(isNew);
  };

  const typeChoices = (
    <div className="flex flex-wrap gap-2.5">
      {creatorTypes.map((value) => (
        <button
          key={value}
          type="button"
          aria-pressed={type === value}
          onClick={() => pickType(value)}
          className={choice(type === value)}
        >
          {creatorLabels[value]}
        </button>
      ))}
    </div>
  );

  const nicheField = (
    <div>
      <label htmlFor={nicheId} className={fieldLabel}>
        {type === 'other'
          ? 'Your topic'
          : 'Be specific, so ideas fit you (optional)'}
      </label>
      <input
        id={nicheId}
        type="text"
        value={niche}
        maxLength={maxNicheLength}
        placeholder={
          type ? `e.g. ${nicheExamples[type][0].toLowerCase()}` : undefined
        }
        onChange={(event) => {
          setNiche(event.target.value);
          setError(null);
        }}
        className={field}
      />
      {type ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {nicheExamples[type].map((example) => (
            <button
              key={example}
              type="button"
              aria-pressed={niche === example}
              onClick={() => {
                setNiche(example);
                setError(null);
              }}
              className={`min-h-11 rounded-full border px-3.5 text-sm transition active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber ${
                niche === example
                  ? 'border-amber text-amber'
                  : 'border-white/10 text-secondary hover:border-cyan/50 hover:text-cyan'
              }`}
            >
              {example}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );

  const postingFields = (
    <div className="space-y-6">
      <ChoiceGroup
        label="Where"
        values={platforms}
        selectedValue={platform}
        onChange={setPlatform}
      />
      <ChoiceGroup
        label="Which language do you speak in your videos?"
        values={languages}
        selectedValue={language}
        onChange={setLanguage}
      />
      <fieldset>
        <legend className="mb-2 text-sm font-medium text-secondary">
          What matters most right now?
        </legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {creatorGoals.map((value) => (
            <label
              key={value}
              className={`flex min-h-14 cursor-pointer items-start gap-3 rounded-lg border px-3.5 py-2.5 transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-amber ${
                goal === value
                  ? 'border-amber bg-amber/10'
                  : 'border-white/10 hover:border-cyan/50'
              }`}
            >
              <input
                type="radio"
                name="goal"
                value={value}
                checked={goal === value}
                onChange={() => setGoal(value)}
                className="mt-1 h-4 w-4 shrink-0 accent-amber"
              />
              <span>
                <span className="block text-sm font-medium text-primary">
                  {goalLabels[value].name}
                </span>
                <span className="block text-xs leading-5 text-secondary">
                  {goalLabels[value].detail}
                </span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );

  const problem = error ? (
    <div className="mt-5">
      <Notice>{error}</Notice>
    </div>
  ) : null;

  if (!isNew) {
    return (
      <form
        className="max-w-2xl"
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          save();
        }}
      >
        <h1 className="font-display text-[1.75rem] font-semibold leading-tight text-primary">
          Your profile
        </h1>
        <p className="mt-1.5 text-sm leading-6 text-secondary">
          Ideas, hooks and answers are written for this.
        </p>
        <h2 className="mb-3 mt-7 text-sm font-semibold text-primary">
          {titles[1]}
        </h2>
        {typeChoices}
        <h2 className="mb-3 mt-8 text-sm font-semibold text-primary">
          {titles[2]}
        </h2>
        {nicheField}
        <h2 className="mb-3 mt-8 text-sm font-semibold text-primary">
          {titles[3]}
        </h2>
        {postingFields}
        {problem}
        <div className="mt-8 flex gap-3">
          <button type="submit" className={primaryButton}>
            Save
          </button>
          {onCancel ? (
            <button type="button" onClick={onCancel} className={quietButton}>
              Cancel
            </button>
          ) : null}
        </div>
      </form>
    );
  }

  return (
    <div className="mx-auto max-w-2xl pt-2 md:pt-[8vh]">
      <div className="flex min-h-11 items-center gap-3">
        {step > 1 ? (
          <button
            type="button"
            onClick={() => setStep((step - 1) as Step)}
            className={`${quietButton} -mx-2`}
          >
            <ArrowLeft size={16} aria-hidden="true" />
            Back
          </button>
        ) : null}
        <p className="text-sm text-secondary">Question {step} of 3</p>
      </div>
      <h1
        ref={headingRef}
        tabIndex={-1}
        className="text-balance mt-2 font-display text-[2rem] font-semibold leading-[1.15] tracking-[-0.015em] text-primary outline-none sm:text-[2.5rem]"
      >
        {titles[step]}
      </h1>
      <form
        key={step}
        className="mt-6 motion-safe:animate-menuIn"
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          if (step === 2) {
            if (nicheMissing) setError('Write what your videos are about.');
            else setStep(3);
          } else if (step === 3) save();
        }}
      >
        {step === 1 ? typeChoices : step === 2 ? nicheField : postingFields}
        {problem}
        {step > 1 ? (
          <button
            type="submit"
            className={`${primaryButton} mt-8 min-h-12 px-6 text-base`}
          >
            {step === 2 ? 'Continue' : 'Get my first ideas'}
          </button>
        ) : null}
      </form>
      {step === 1 ? (
        <p className="mt-8 text-sm text-secondary">
          Already have a script?{' '}
          <Link
            to="/app/create"
            className="inline-flex min-h-11 items-center text-amber underline underline-offset-4 transition-colors hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
          >
            Skip this and write hooks
          </Link>
        </p>
      ) : null}
    </div>
  );
}
