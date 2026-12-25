import { ArrowLeft, ChevronDown, Trash2 } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { scriptsPath, transcriptPath } from '../../config/routes';
import { useAccountId } from '../../hooks/useAccountData';
import { usePageMeta } from '../../hooks/usePageMeta';
import { usePostSession, useTranscriptActions } from '../../hooks/usePosts';
import { cloudMessage } from '../../services/cloud';
import { toStoredPosts } from '../../services/postService';
import { languages } from '../../types/hooks';
import {
  postLimits,
  type PostSource,
  type PublishSet,
} from '../../types/publishing';
import { createId } from '../../utils/localStore';
import { showToast } from '../../utils/toast';
import { Reveal } from '../Reveal';
import { quietButton, secondaryButton, textArea } from '../styles';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Field } from '../ui/Field';
import { GrowingText } from '../ui/GrowingText';
import { SelectField } from '../ui/SelectField';
import { LoadPosts } from './LoadPosts';
import { PostDesk } from './PostDesk';

const untitled = 'Untitled transcript';

function TranscriptPosts({
  source,
  set,
  active,
}: {
  source: PostSource;
  set: PublishSet;
  active: boolean;
}) {
  const navigate = useNavigate();
  const hasAccount = useAccountId() !== '';
  const { start, remove } = useTranscriptActions();
  const stored = useMemo(() => toStoredPosts(set), [set]);
  const { session, state } = usePostSession(source, stored);
  const { content } = state;
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  /** Null unless it was emptied: a transcript can't be saved without words. */
  const [emptied, setEmptied] = useState<string | null>(null);
  const textId = useId();
  const name = content.title.trim() || untitled;
  usePageMeta(active ? `Posting ${name} – HookLab.AI` : null, '/app');

  return (
    <>
      <GrowingText
        aria-label="Name of the transcript"
        placeholder={untitled}
        value={content.title}
        maxLength={postLimits.title}
        onChange={(event) => {
          const title = event.target.value.replace(/\s*\n\s*/g, ' ');
          session.change((now) => ({ ...now, title }));
        }}
        className="-mx-2 min-h-11 w-[calc(100%+1rem)] rounded-md border border-transparent bg-transparent px-2 py-1 font-display !text-2xl font-semibold !leading-tight tracking-[-0.01em] text-primary outline-none transition-colors placeholder:text-secondary hover:border-white/15 focus:border-cyan focus:ring-2 focus:ring-cyan/30 sm:!text-[1.75rem]"
      />
      <h1 className="sr-only">{name}</h1>
      <div className="-mx-2 flex flex-wrap">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={textId}
          onClick={() => setOpen((current) => !current)}
          className={quietButton}
        >
          <ChevronDown
            size={16}
            aria-hidden="true"
            className={`transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
          />
          Transcript
        </button>
        <button
          type="button"
          onClick={() => setDeleting(true)}
          className={quietButton}
        >
          <Trash2 size={16} aria-hidden="true" />
          Delete
        </button>
      </div>
      <Reveal open={open} id={textId}>
        <div className="max-w-3xl space-y-4 pb-4 pt-2">
          <Field
            label="What is said"
            error={
              emptied === null
                ? undefined
                : 'A transcript needs some words. The last ones are kept until you type new ones.'
            }
            count={{
              length: content.transcript.length,
              max: postLimits.transcript,
            }}
          >
            {(control) => (
              <GrowingText
                {...control}
                value={emptied ?? content.transcript}
                maxLength={postLimits.transcript}
                onChange={(event) => {
                  const transcript = event.target.value;
                  setEmptied(transcript.trim() ? null : transcript);
                  if (transcript.trim()) {
                    session.change((now) => ({ ...now, transcript }));
                  }
                }}
                className={textArea}
              />
            )}
          </Field>
          <div className="max-w-60">
            <SelectField
              label="Language of the posts"
              value={content.language}
              options={languages}
              onChange={(language) => {
                if (language) session.change((now) => ({ ...now, language }));
              }}
            />
          </div>
        </div>
      </Reveal>
      <PostDesk
        source={source}
        name={name}
        material={{
          from: 'transcript',
          language: content.language,
          words: content.transcript,
          facts: '',
          cta: '',
        }}
        canAsk={content.transcript.trim().length >= postLimits.minTranscript}
        session={session}
        state={state}
        active={active}
        onGone={() =>
          start.mutate(
            { id: createId(), content },
            {
              onSuccess: ({ id }) =>
                void navigate(transcriptPath(hasAccount, id), {
                  replace: true,
                }),
              onError: (error) =>
                showToast(cloudMessage(error), { tone: 'problem' }),
            },
          )
        }
      />
      {deleting && active ? (
        <ConfirmDialog
          title={`Delete “${name}”?`}
          confirmLabel="Delete transcript"
          busy={remove.isPending}
          onClose={() => setDeleting(false)}
          onConfirm={() =>
            // Whatever is still being saved must not come back afterwards.
            void session.flush().then(() =>
              remove.mutate(source.id, {
                onSuccess: () =>
                  void navigate(scriptsPath(hasAccount), { replace: true }),
                onError: (error) => {
                  setDeleting(false);
                  showToast(cloudMessage(error), { tone: 'problem' });
                },
              }),
            )
          }
        >
          The transcript and all post texts written from it are deleted for
          good.
        </ConfirmDialog>
      ) : null}
    </>
  );
}

/** The post texts of something that was filmed or recorded already. */
export default function TranscriptWorkspace({
  id,
  active,
}: {
  id: string;
  active: boolean;
}) {
  const hasAccount = useAccountId() !== '';
  const listPath = scriptsPath(hasAccount);
  const source = useMemo<PostSource>(() => ({ kind: 'transcript', id }), [id]);

  return (
    <div>
      <Link to={listPath} className={`${quietButton} -mx-2 -mt-2 mb-1`}>
        <ArrowLeft size={16} aria-hidden="true" />
        Scripts
      </Link>
      <LoadPosts
        source={source}
        missing={
          <>
            <h1 className="mb-4 font-display text-[1.75rem] font-semibold leading-tight text-primary">
              Transcript not found
            </h1>
            <p className="max-w-[60ch] text-sm leading-6 text-secondary">
              It may have been deleted, or it is kept somewhere else: a guest's
              transcripts stay in the browser they were pasted in.
            </p>
            <Link to={listPath} className={`${secondaryButton} mt-4`}>
              See your scripts
            </Link>
          </>
        }
      >
        {(set) =>
          set ? (
            <TranscriptPosts source={source} set={set} active={active} />
          ) : null
        }
      </LoadPosts>
    </div>
  );
}
