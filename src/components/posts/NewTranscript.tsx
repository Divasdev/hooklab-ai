import { ArrowLeft } from 'lucide-react';
import { type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { scriptsPath, transcriptPath } from '../../config/routes';
import { useAccountId } from '../../hooks/useAccountData';
import { useLocalStore } from '../../hooks/useLocalStore';
import { usePageMeta } from '../../hooks/usePageMeta';
import { useTranscriptActions } from '../../hooks/usePosts';
import { cloudMessage } from '../../services/cloud';
import { languages } from '../../types/hooks';
import { postLimits } from '../../types/publishing';
import { defaultsStore } from '../../utils/creatorDna';
import { cleanTranscript } from '../../utils/publishing';
import {
  newTranscriptSetup,
  titleForTranscript,
  transcriptSetupStore,
  type TranscriptSetup,
} from '../../utils/transcriptSetup';
import { profileStore } from '../../utils/workspace';
import { Notice } from '../Notice';
import { PageHeader } from '../PageHeader';
import { field, primaryButton, quietButton, textArea } from '../styles';
import { Field } from '../ui/Field';
import { SelectField } from '../ui/SelectField';

/** Starts post texts from something that was recorded already. */
export function NewTranscript({ active }: { active: boolean }) {
  const navigate = useNavigate();
  const hasAccount = useAccountId() !== '';
  const { start } = useTranscriptActions();
  const setup = useLocalStore(transcriptSetupStore);
  const defaults = useLocalStore(defaultsStore);
  const profile = useLocalStore(profileStore);
  usePageMeta(active ? 'Posts from a transcript – HookLab.AI' : null, '/app');
  const change = (fields: Partial<TranscriptSetup>): void => {
    transcriptSetupStore.set((now) => ({
      ...(now ?? newTranscriptSetup()),
      ...fields,
    }));
    start.reset();
  };

  const language =
    setup?.language ?? defaults?.language ?? profile?.language ?? 'English';
  const text = setup?.text ?? '';
  const clean = cleanTranscript(text);
  const over = clean.length - postLimits.transcript;
  const canStart = clean.length >= postLimits.minTranscript && over <= 0;

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    if (!setup || !canStart || start.isPending) return;
    start.mutate(
      {
        id: setup.id,
        content: {
          title: setup.title.trim() || titleForTranscript(clean),
          language,
          transcript: clean,
          versions: [],
        },
      },
      {
        onSuccess: ({ id }) => {
          transcriptSetupStore.set((now) => (now?.id === id ? null : now));
          void navigate(transcriptPath(hasAccount, id), { replace: true });
        },
      },
    );
  };

  return (
    <div>
      <Link
        to={scriptsPath(hasAccount)}
        className={`${quietButton} -mx-2 -mt-2 mb-1`}
      >
        <ArrowLeft size={16} aria-hidden="true" />
        Scripts
      </Link>
      <PageHeader title="Posts from a transcript">
        Paste what is said in a video, a podcast or a live stream. You get
        titles, captions, short scripts and slides from it.
      </PageHeader>
      <form onSubmit={submit} className="mt-6 max-w-3xl space-y-5">
        <Field
          label="Transcript"
          hint="Times and subtitle numbers are taken out for you."
          error={
            over > 0
              ? `This is ${over.toLocaleString('en-IN')} characters too long. Keep the part the posts are about.`
              : undefined
          }
          count={{ length: clean.length, max: postLimits.transcript }}
        >
          {(control) => (
            <textarea
              {...control}
              rows={12}
              value={text}
              onChange={(event) => change({ text: event.target.value })}
              className={textArea}
            />
          )}
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Name" optional>
            {(control) => (
              <input
                {...control}
                type="text"
                value={setup?.title ?? ''}
                maxLength={postLimits.title}
                onChange={(event) => change({ title: event.target.value })}
                className={field}
              />
            )}
          </Field>
          <SelectField
            label="Language of the posts"
            value={language}
            options={languages}
            onChange={(value) => change({ language: value || null })}
          />
        </div>
        {start.error ? <Notice>{cloudMessage(start.error)}</Notice> : null}
        <button
          type="submit"
          disabled={!canStart || start.isPending}
          className={primaryButton}
        >
          {start.isPending ? 'Saving…' : 'Go on to the posts'}
        </button>
      </form>
    </div>
  );
}
