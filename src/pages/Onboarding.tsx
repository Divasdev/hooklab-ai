import { ArrowLeft } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';

import { ChoiceGroup } from '../components/ChoiceGroup';
import { TypePicker } from '../components/creator/TypePicker';
import { Notice } from '../components/Notice';
import {
  field,
  primaryButton,
  quietButton,
  secondaryButton,
} from '../components/styles';
import { Field } from '../components/ui/Field';
import { MultiChoice } from '../components/ui/MultiChoice';
import { creatorLabels } from '../data/creators';
import {
  goalNames,
  levelNames,
  toneNames,
  traitNames,
} from '../data/creatorDna';
import {
  useDna,
  useProfile,
  useSaveDna,
  useSaveProfile,
} from '../hooks/useAccountData';
import { cloudMessage } from '../services/cloud';
import {
  contentGoals,
  lastOnboardingStep,
  type CreatorDna,
} from '../types/account';
import { audienceLevels, personalityTraits } from '../types/creator';
import { languages, platforms, tones } from '../types/hooks';
import { dnaCompletion } from '../utils/creatorDna';
import { checkDna, dnaMax } from '../utils/dnaForm';
import { readGuestProfile } from '../utils/guestImport';
import type { FormErrors } from '../utils/projectForm';
import { homePath } from '../utils/returnPath';

const steps = [
  {
    title: 'Who are you, and what do you make?',
    intro: 'Ideas and hooks are written for this.',
  },
  {
    title: 'Where do you post?',
    intro: 'Pick all that apply. The first one you pick is used by default.',
  },
  {
    title: 'Who are you talking to?',
    intro: 'So hooks use words your viewers know.',
  },
  {
    title: 'How should it sound?',
    intro: 'Pick what feels like you. You can change it any time.',
  },
  {
    title: 'Your Creator DNA',
    intro: 'This is what HookLab works from.',
  },
];

/** What a guest already answered in this browser, offered as a start. */
const withGuestAnswers = (
  dna: CreatorDna,
): { dna: CreatorDna; filled: boolean } => {
  const guest = dna.creator_type ? null : readGuestProfile();
  if (!guest) return { dna, filled: false };
  return {
    filled: true,
    dna: {
      ...dna,
      creator_type: guest.type,
      niche: guest.niche,
      preferred_platforms: [guest.platform],
      preferred_languages: [guest.language],
    },
  };
};

function Steps({
  start,
  saved,
  onNewProject,
}: {
  start: number;
  saved: CreatorDna;
  onNewProject: () => void;
}) {
  const navigate = useNavigate();
  const { data: profile } = useProfile();
  const saveDna = useSaveDna();
  const saveProfile = useSaveProfile();
  const [{ dna: first, filled }] = useState(() => withGuestAnswers(saved));
  const [dna, setDna] = useState(first);
  const [step, setStep] = useState(start);
  const [errors, setErrors] = useState<FormErrors<CreatorDna>>({});
  const [failure, setFailure] = useState('');
  const headingRef = useRef<HTMLHeadingElement>(null);
  const busy = saveDna.isPending || saveProfile.isPending;
  const isLast = step === lastOnboardingStep;

  const shownStep = useRef(step);
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    window.scrollTo(0, 0);
    // The question changed, so a screen reader should hear the new one.
    headingRef.current?.focus();
  }, [step]);

  const set = (change: Partial<CreatorDna>): void => {
    setDna((current) => ({ ...current, ...change }));
    setErrors({});
    setFailure('');
  };

  /** Every step is saved, so closing the page loses nothing. */
  const goOn = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (busy) return;
    const checked = checkDna(dna);
    if (!checked.ok) {
      setErrors(checked.errors);
      return;
    }
    if (step === 1 && !dna.creator_type) {
      setFailure('Pick the kind of videos you make, or skip for now.');
      return;
    }
    try {
      await saveDna.mutateAsync(checked.dna);
      await saveProfile.mutateAsync({
        onboardingStep: step + 1,
        ...(profile?.name || !checked.dna.creator_name
          ? {}
          : { name: checked.dna.creator_name }),
      });
      setStep(step + 1);
    } catch (error) {
      setFailure(cloudMessage(error));
    }
  };

  const finish = async (then?: () => void): Promise<void> => {
    if (busy) return;
    try {
      await saveProfile.mutateAsync({ onboardingCompleted: true });
      void navigate(homePath, { replace: true });
      then?.();
    } catch (error) {
      setFailure(cloudMessage(error));
    }
  };

  const summary: Array<[string, string]> = [
    ['Name', dna.creator_name],
    [
      'Videos',
      [dna.creator_type && creatorLabels[dna.creator_type], dna.niche]
        .filter(Boolean)
        .join(': '),
    ],
    ['Platforms', dna.preferred_platforms.join(', ')],
    ['Languages', dna.preferred_languages.join(', ')],
    [
      'Viewers',
      [
        dna.target_audience,
        dna.audience_level && levelNames[dna.audience_level],
      ]
        .filter(Boolean)
        .join(' · '),
    ],
    [
      'Sound',
      [
        dna.preferred_tone && toneNames[dna.preferred_tone],
        ...dna.personality.map((trait) => traitNames[trait]),
      ]
        .filter(Boolean)
        .join(', '),
    ],
    ['Goals', dna.content_goals.map((goal) => goalNames[goal]).join(', ')],
  ];

  return (
    <div className="mx-auto max-w-2xl pt-2 md:pt-[5vh]">
      <div className="flex min-h-11 items-center gap-4">
        {step > 1 ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setFailure('');
              setStep(step - 1);
            }}
            className={`${quietButton} -mx-2`}
          >
            <ArrowLeft size={16} aria-hidden="true" />
            Back
          </button>
        ) : null}
        <p className="text-sm tabular-nums text-secondary">
          Step {step} of {lastOnboardingStep}
        </p>
        {isLast ? null : (
          <button
            type="button"
            disabled={busy}
            onClick={() => void finish()}
            className={`${quietButton} -mr-2 ml-auto`}
          >
            Skip for now
          </button>
        )}
      </div>
      <div aria-hidden="true" className="mt-1 grid h-1 grid-cols-5 gap-1.5">
        {steps.map(({ title }, index) => (
          <span
            key={title}
            className={`rounded-full ${index < step ? 'bg-amber' : 'bg-white/15'}`}
          />
        ))}
      </div>

      <h1
        ref={headingRef}
        tabIndex={-1}
        className="text-balance mt-7 font-display text-[1.75rem] font-semibold leading-tight tracking-[-0.01em] text-primary outline-none sm:text-[2rem]"
      >
        {steps[step - 1].title}
      </h1>
      <p className="mt-2 text-sm leading-6 text-secondary">
        {steps[step - 1].intro}
        {step === 1 && filled
          ? ' Filled in from your answers in this browser; change anything that is off.'
          : ''}
      </p>

      <form
        key={step}
        noValidate
        onSubmit={(event) => void goOn(event)}
        className="mt-7 space-y-7 motion-safe:animate-menuIn"
      >
        {step === 1 ? (
          <>
            <Field
              label="Creator name"
              hint="How viewers know you. It is never sent to the AI."
              error={errors.creator_name}
            >
              {(control) => (
                <input
                  {...control}
                  type="text"
                  autoComplete="nickname"
                  value={dna.creator_name}
                  maxLength={dnaMax.creator_name}
                  onChange={(event) =>
                    set({ creator_name: event.target.value })
                  }
                  className={field}
                />
              )}
            </Field>
            <TypePicker
              type={dna.creator_type}
              niche={dna.niche}
              nicheError={errors.niche}
              onChange={set}
            />
          </>
        ) : step === 2 ? (
          <MultiChoice
            label="Platforms"
            values={platforms}
            selected={dna.preferred_platforms}
            onChange={(preferred_platforms) => set({ preferred_platforms })}
          />
        ) : step === 3 ? (
          <>
            <Field
              label="Who are your videos for?"
              optional
              error={errors.target_audience}
            >
              {(control) => (
                <input
                  {...control}
                  type="text"
                  value={dna.target_audience}
                  maxLength={dnaMax.target_audience}
                  placeholder="Students who want to travel cheaply"
                  onChange={(event) =>
                    set({ target_audience: event.target.value })
                  }
                  className={field}
                />
              )}
            </Field>
            <ChoiceGroup
              label="How much do they already know?"
              values={audienceLevels}
              selectedValue={dna.audience_level ?? undefined}
              formatValue={(value) => levelNames[value]}
              onChange={(audience_level) => set({ audience_level })}
            />
            <MultiChoice
              label="Languages you speak in videos"
              values={languages}
              selected={dna.preferred_languages}
              onChange={(preferred_languages) => set({ preferred_languages })}
            />
          </>
        ) : step === 4 ? (
          <>
            <ChoiceGroup
              label="Usual tone"
              values={tones}
              selectedValue={dna.preferred_tone ?? undefined}
              formatValue={(value) => toneNames[value]}
              onChange={(preferred_tone) => set({ preferred_tone })}
            />
            <MultiChoice
              label="On camera you are"
              values={personalityTraits}
              selected={dna.personality}
              formatValue={(value) => traitNames[value]}
              onChange={(personality) => set({ personality })}
            />
            <MultiChoice
              label="What do you want from your videos?"
              values={contentGoals}
              selected={dna.content_goals}
              formatValue={(value) => goalNames[value]}
              onChange={(content_goals) => set({ content_goals })}
            />
          </>
        ) : (
          <>
            <dl className="divide-y divide-white/10 border-y border-white/10 text-sm">
              {summary.map(([name, value]) => (
                <div
                  key={name}
                  className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-4 py-3"
                >
                  <dt className="text-secondary">{name}</dt>
                  <dd
                    className={`break-words ${value ? 'text-primary' : 'text-muted'}`}
                  >
                    {value || 'Not set'}
                  </dd>
                </div>
              ))}
            </dl>
            <p className="text-sm leading-6 text-secondary">
              That's {dnaCompletion(dna).percent}% of your Creator DNA. Add
              examples of your own words later and hooks will sound more like
              you.
            </p>
          </>
        )}

        {failure ? <Notice>{failure}</Notice> : null}

        {isLast ? (
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => void finish()}
              className={`${primaryButton} min-h-12 px-6 text-base`}
            >
              Open dashboard
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void finish(onNewProject)}
              className={`${secondaryButton} min-h-12 px-5 text-base`}
            >
              Create first project
            </button>
          </div>
        ) : (
          <button
            type="submit"
            disabled={busy}
            className={`${primaryButton} min-h-12 px-6 text-base`}
          >
            {busy ? 'Saving…' : 'Continue'}
          </button>
        )}
      </form>
    </div>
  );
}

/** The first visit. Saves into the same Creator DNA that has its own page. */
export default function Onboarding({
  onNewProject,
}: {
  onNewProject: () => void;
}) {
  const { data: profile, error: profileError } = useProfile();
  const { data: dna, error: dnaError } = useDna();
  // Decided on arrival: finishing the last step leaves by itself.
  const [wasDone] = useState(profile?.onboardingCompleted === true);
  if (wasDone) return <Navigate to={homePath} replace />;

  const error = profileError ?? dnaError;
  if (!profile || !dna) {
    return error ? <Notice>{cloudMessage(error)}</Notice> : null;
  }
  return (
    <Steps
      start={Math.min(Math.max(1, profile.onboardingStep), lastOnboardingStep)}
      saved={dna}
      onNewProject={onNewProject}
    />
  );
}
