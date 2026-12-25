import { LoaderCircle, Plus, X } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';

import { useAccount } from '../hooks/useAccount';
import { useAccountId } from '../hooks/useAccountData';
import { useLocalStore } from '../hooks/useLocalStore';
import { useVoiceSwitch } from '../hooks/useVoiceSync';
import { errorMessage } from '../services/api';
import { learnVoice } from '../services/studioApi';
import { studioLimits } from '../types/studio';
import { countEvent } from '../utils/appEvents';
import {
  profileStore,
  voiceSamplesStore,
  voiceStore,
} from '../utils/workspace';
import { ConfirmButton } from './ConfirmButton';
import { VoiceSync } from './creator/VoiceSync';
import { Notice } from './Notice';
import {
  primaryButton,
  quietButton,
  secondaryButton,
  textLink,
} from './styles';
import { Link } from 'react-router-dom';

const {
  minSamples,
  maxSamples,
  minSample,
  sample: sampleLength,
} = studioLimits;

const atLeast = (samples: string[], count: number): string[] => [
  ...samples,
  ...Array.from({ length: Math.max(0, count - samples.length) }, () => ''),
];

/** Pro: learns how the creator talks from scripts they already wrote. */
export function VoicePanel() {
  const { status } = useAccount();
  const profile = useLocalStore(profileStore);
  const voice = useLocalStore(voiceStore);
  const stored = useLocalStore(voiceSamplesStore);
  const [samples, setSamples] = useState(() => atLeast(stored, minSamples));
  const [editing, setEditing] = useState(false);
  const [learning, setLearning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const formId = useId();
  const hasAccount = useAccountId() !== '';
  const sync = useVoiceSwitch();

  const isPro = status?.plan === 'pro';
  const usable = samples
    .map((text) => text.trim())
    .filter((text) => text.length >= minSample);
  const missing = Math.max(0, minSamples - usable.length);

  if (!isPro && !voice) {
    return (
      <p className="max-w-[60ch] text-sm leading-6 text-secondary">
        Paste a few of your own scripts and HookLab learns how you talk: your
        words, your rhythm, what you never say. New hooks, ideas and answers
        then sound like you. This is part of Pro.{' '}
        <Link to="/app/you#plan" className={textLink}>
          See what Pro adds
        </Link>
      </p>
    );
  }

  const change = (next: string[]): void => {
    setSamples(next);
    voiceSamplesStore.set(next.filter((text) => text.trim()));
  };

  const learn = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (learning || missing > 0) return;
    setLearning(true);
    setError(null);
    try {
      voiceStore.set(await learnVoice(usable));
      countEvent('voice_made');
      setEditing(false);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setLearning(false);
    }
  };

  if (voice && !editing) {
    return (
      <div className="max-w-[68ch]">
        <p className="text-sm leading-6 text-primary">{voice.summary}</p>
        <dl className="mt-4 space-y-3 text-sm leading-6">
          <div>
            <dt className="text-secondary">How you talk</dt>
            <dd className="text-primary">{voice.traits.join(' · ')}</dd>
          </div>
          {voice.phrases.length > 0 ? (
            <div>
              <dt className="text-secondary">Words you use</dt>
              <dd className="text-primary">{voice.phrases.join(' · ')}</dd>
            </div>
          ) : null}
          {voice.avoid.length > 0 ? (
            <div>
              <dt className="text-secondary">What you don't do</dt>
              <dd className="text-primary">{voice.avoid.join(' · ')}</dd>
            </div>
          ) : null}
          {voice.sample ? (
            <div>
              <dt className="text-secondary">A line in your voice</dt>
              <dd className="text-base font-medium text-primary">
                “{voice.sample}”
              </dd>
            </div>
          ) : null}
        </dl>
        {isPro ? null : (
          <p className="mt-4 text-sm leading-6 text-amber">
            Your voice is kept, but it's only used while Pro is active.
          </p>
        )}
        <div className="mt-5 flex flex-wrap gap-3">
          {isPro ? (
            <button
              type="button"
              onClick={() => setEditing(true)}
              className={secondaryButton}
            >
              Doesn't sound like you? Update it
            </button>
          ) : null}
          <ConfirmButton
            label="Remove my voice"
            question={
              sync.copy
                ? 'This removes the voice here and in your account, and the scripts it came from.'
                : 'This removes the voice and the scripts it came from.'
            }
            confirmLabel="Remove it"
            onConfirm={() => {
              // The account first: a copy left there would come back.
              void sync.removeEverywhere().then((done) => {
                if (!done) return;
                voiceStore.set(null);
                voiceSamplesStore.set([]);
                setSamples(atLeast([], minSamples));
              });
            }}
          />
        </div>
        {hasAccount ? <VoiceSync sync={sync} voice={voice} /> : null}
      </div>
    );
  }

  if (!profile) {
    return (
      <p className="text-sm leading-6 text-secondary">
        <Link to="/app/setup" className={textLink}>
          Tell HookLab what you make
        </Link>{' '}
        first, then teach it your voice.
      </p>
    );
  }

  if (!editing && stored.length === 0) {
    return (
      <div className="max-w-[60ch]">
        <p className="text-sm leading-6 text-secondary">
          HookLab hasn't learned how you talk yet. Give it a few scripts you
          wrote, and new hooks, ideas and answers will sound like you.
        </p>
        <button
          type="button"
          onClick={() => setEditing(true)}
          className={`${primaryButton} mt-4`}
        >
          Teach it my voice
        </button>
      </div>
    );
  }

  return (
    <form
      onSubmit={(event) => void learn(event)}
      className="max-w-[68ch]"
      aria-busy={learning}
    >
      <p className="text-sm leading-6 text-secondary">
        Paste {minSamples} to {maxSamples} scripts or captions you wrote
        yourself. Pick ones that sound most like you, not the ones with the most
        views.
      </p>
      <div className="mt-4 space-y-4">
        {samples.map((text, index) => {
          const short =
            text.trim().length > 0 && text.trim().length < minSample;
          return (
            // Samples have no identity of their own; their place is their name.
            <div key={index}>
              <div className="flex min-h-11 items-center justify-between">
                <label
                  htmlFor={`${formId}-${index}`}
                  className="text-sm font-medium text-secondary"
                >
                  Script {index + 1}
                </label>
                {samples.length > minSamples ? (
                  <button
                    type="button"
                    aria-label={`Remove script ${index + 1}`}
                    disabled={learning}
                    onClick={() =>
                      change(samples.filter((_, place) => place !== index))
                    }
                    className={quietButton}
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                ) : null}
              </div>
              <textarea
                id={`${formId}-${index}`}
                rows={4}
                maxLength={sampleLength}
                disabled={learning}
                value={text}
                onChange={(event) =>
                  change(
                    samples.map((item, place) =>
                      place === index ? event.target.value : item,
                    ),
                  )
                }
                aria-describedby={short ? `${formId}-${index}-hint` : undefined}
                className="w-full resize-y rounded-md border border-white/15 bg-bg/60 px-3 py-2.5 text-sm leading-6 text-primary outline-none transition-colors placeholder:text-muted focus:border-cyan disabled:opacity-60"
              />
              {short ? (
                <p
                  id={`${formId}-${index}-hint`}
                  className="mt-1 text-xs text-secondary"
                >
                  Too short to learn from. Add a few more words.
                </p>
              ) : null}
            </div>
          );
        })}
      </div>
      {samples.length < maxSamples ? (
        <button
          type="button"
          disabled={learning}
          onClick={() => setSamples([...samples, ''])}
          className={`${quietButton} -mx-2 mt-2`}
        >
          <Plus size={16} aria-hidden="true" />
          Add another script
        </button>
      ) : null}
      {error ? (
        <div className="mt-4">
          <Notice>{error}</Notice>
        </div>
      ) : null}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={learning || missing > 0}
          className={primaryButton}
        >
          {learning ? (
            <LoaderCircle
              size={16}
              className="animate-spin"
              aria-hidden="true"
            />
          ) : null}
          {learning ? 'Reading your scripts…' : 'Learn my voice'}
        </button>
        {voice ? (
          <button
            type="button"
            disabled={learning}
            onClick={() => setEditing(false)}
            className={quietButton}
          >
            Cancel
          </button>
        ) : null}
        {missing > 0 ? (
          <p className="text-sm text-secondary">
            {missing} more {missing === 1 ? 'script' : 'scripts'} to go
          </p>
        ) : null}
      </div>
      <p className="mt-3 text-xs leading-5 text-secondary">
        Your scripts are sent to the AI once, to learn from. HookLab's server
        doesn't keep them.
      </p>
    </form>
  );
}
