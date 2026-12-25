import { Check, MessageSquare } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useId,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';

import { Notice } from '../components/Notice';
import {
  field,
  primaryButton,
  quietButton,
  secondaryButton,
  sectionTitle,
  textArea,
  textLink,
} from '../components/styles';
import { SceneTexts } from '../components/team/SceneTexts';
import { Field } from '../components/ui/Field';
import { SkeletonRows } from '../components/ui/Skeleton';
import { usePageMeta } from '../hooks/usePageMeta';
import { linkMessage } from '../services/cloud';
import {
  commentOnReview,
  decideOnReview,
  openReview,
} from '../services/reviewService';
import {
  teamLimits,
  type ClientReview,
  type ReviewDecision,
} from '../types/teams';
import { describeDay, toDay } from '../utils/dates';
import { describeTime } from '../utils/projects';
import { readSecret } from '../utils/secretLinks';

type Answer = Awaited<ReturnType<typeof commentOnReview>>;
type Comment = ClientReview['comments'][number];
type Script = ClientReview['scripts'][number];

/** For this tab only, so reloading the page works after the link is tidied up. */
const tabKey = 'hooklab-review';
const readToken = (hash: string): string | null => {
  const token = readSecret(hash);
  try {
    if (token) sessionStorage.setItem(tabKey, token);
    return token ?? readSecret(sessionStorage.getItem(tabKey) ?? '');
  } catch {
    return token;
  }
};

function Frame({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-bg text-primary">
      <header className="mx-auto w-full max-w-3xl px-5 pt-5 sm:px-8">
        <p className="font-mono text-xs font-medium uppercase tracking-[0.22em] text-amber">
          HookLab.AI
        </p>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-5 pb-20 pt-8 sm:px-8">
        {children}
      </main>
      <footer className="mx-auto w-full max-w-3xl px-5 pb-8 text-xs leading-5 text-secondary sm:px-8">
        <Link to="/privacy" className={`${textLink} py-2`}>
          Privacy
        </Link>
      </footer>
    </div>
  );
}

/** What was said about one script or about the project, and room for more. */
function Conversation({
  comments,
  review,
  scenes,
  label,
  onSend,
}: {
  comments: Comment[];
  review: ClientReview;
  /** Lets a comment say which scene it means. */
  scenes?: Script['scenes'];
  label: string;
  onSend: (body: string, sceneId?: string) => Promise<string | null>;
}) {
  const titleId = useId();
  const [body, setBody] = useState('');
  const [scene, setScene] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const placeOf = (id: string | null): string => {
    const at = scenes?.findIndex((item) => item.id === id) ?? -1;
    return at >= 0 ? `, about scene ${at + 1}` : '';
  };

  const send = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (!body.trim()) return setProblem('Write your comment first.');
    setBusy(true);
    const failed = await onSend(body.trim(), scene || undefined);
    setBusy(false);
    setProblem(failed ?? '');
    if (!failed) {
      setBody('');
      setScene('');
    }
  };
  if (!review.canComment && comments.length === 0) return null;

  return (
    <section aria-labelledby={titleId} className="mt-8">
      <h3 id={titleId} className="text-base font-semibold text-primary">
        {label}
      </h3>
      {comments.length > 0 ? (
        <ul className="mt-3 divide-y divide-white/10 border-y border-white/10">
          {comments.map((comment) => (
            <li key={comment.id} className="py-3">
              <p className="text-xs leading-5 text-secondary">
                <span className="font-medium text-primary">
                  {comment.name ?? review.team}
                </span>
                {placeOf(comment.sceneId)}, {describeTime(comment.at)}
              </p>
              <p className="mt-0.5 max-w-[68ch] whitespace-pre-wrap break-words text-sm leading-6 text-primary">
                {comment.body}
              </p>
            </li>
          ))}
        </ul>
      ) : null}
      {review.canComment ? (
        <form
          noValidate
          onSubmit={(event) => void send(event)}
          className="mt-4 max-w-[68ch] space-y-3"
        >
          <Field
            label="Your comment"
            error={problem}
            count={{ length: body.length, max: teamLimits.comment }}
          >
            {(control) => (
              <textarea
                {...control}
                rows={3}
                value={body}
                maxLength={teamLimits.comment}
                onChange={(event) => {
                  setBody(event.target.value);
                  setProblem('');
                }}
                className={textArea}
              />
            )}
          </Field>
          <div className="flex flex-wrap items-center gap-3">
            {scenes && scenes.length > 1 ? (
              <select
                aria-label="What it is about"
                value={scene}
                onChange={(event) => setScene(event.target.value)}
                className={`${field} !w-auto`}
              >
                <option value="">The whole script</option>
                {scenes.map(({ id }, index) => (
                  <option key={id} value={id}>
                    Scene {index + 1}
                  </option>
                ))}
              </select>
            ) : null}
            <button type="submit" disabled={busy} className={secondaryButton}>
              <MessageSquare size={16} aria-hidden="true" />
              {busy ? 'Sending…' : 'Send comment'}
            </button>
          </div>
        </form>
      ) : null}
    </section>
  );
}

/** Yes or not yet, about exactly the text that is on this page. */
function Decision({
  script,
  onDecide,
}: {
  script: Script;
  onDecide: (
    decision: ReviewDecision,
    message: string,
  ) => Promise<string | null>;
}) {
  const [asking, setAsking] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const { decision } = script;

  const decide = async (choice: ReviewDecision): Promise<void> => {
    if (choice === 'changes' && !message.trim()) {
      return setProblem('Write what should change.');
    }
    setBusy(true);
    const failed = await onDecide(
      choice,
      choice === 'changes' ? message.trim() : '',
    );
    setBusy(false);
    setProblem(failed ?? '');
    if (!failed) {
      setAsking(false);
      setMessage('');
    }
  };

  return (
    <div className="mt-6 rounded-lg bg-surface-elevated p-4 sm:p-5">
      {decision ? (
        <p
          role="status"
          className={`mb-3 text-sm leading-6 ${decision.isCurrent ? 'text-primary' : 'text-amber'}`}
        >
          {decision.status === 'approved' && decision.isCurrent ? (
            <Check
              size={16}
              aria-hidden="true"
              className="mr-2 inline-block text-cyan"
            />
          ) : null}
          {decision.name}{' '}
          {decision.status === 'approved'
            ? 'approved this script'
            : 'asked for changes'}{' '}
          {describeTime(decision.at)}.{' '}
          {decision.isCurrent
            ? null
            : 'The text has changed since then, so please look at it again.'}
          {decision.note ? (
            <span className="block whitespace-pre-wrap break-words text-secondary">
              {decision.note}
            </span>
          ) : null}
        </p>
      ) : null}
      {asking ? (
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void decide('changes');
          }}
        >
          <Field label="What should change?" error={problem}>
            {(control) => (
              <textarea
                {...control}
                autoFocus
                rows={3}
                value={message}
                maxLength={teamLimits.note}
                onChange={(event) => {
                  setMessage(event.target.value);
                  setProblem('');
                }}
                className={textArea}
              />
            )}
          </Field>
          <div className="mt-3 flex flex-wrap gap-3">
            <button type="submit" disabled={busy} className={primaryButton}>
              {busy ? 'Sending…' : 'Send'}
            </button>
            <button
              type="button"
              onClick={() => {
                setAsking(false);
                setProblem('');
              }}
              className={quietButton}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <>
          <div className="flex flex-wrap gap-3">
            {decision?.status === 'approved' && decision.isCurrent ? null : (
              <button
                type="button"
                disabled={busy}
                onClick={() => void decide('approved')}
                className={primaryButton}
              >
                <Check size={17} aria-hidden="true" />
                Approve this script
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => setAsking(true)}
              className={secondaryButton}
            >
              Ask for changes
            </button>
          </div>
          {problem ? (
            <p role="alert" className="mt-3 text-sm leading-6 text-amber">
              {problem}
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}

const refusals: Record<Exclude<Answer, 'saved'>, string> = {
  changed:
    'The text was changed while you were reading. This is the new one: read it again, then decide.',
  closed: 'This link no longer works.',
  too_many: 'That was a lot in one hour. Try again a little later.',
};

/**
 * What a client sees behind a link: the words of one script or of a project's
 * scripts, their own comments and the team's answers. They have no account.
 */
export default function Review() {
  const { hash } = useLocation();
  const navigate = useNavigate();
  const [token] = useState(() => readToken(hash));
  const [review, setReview] = useState<ClientReview | null>(null);
  const [state, setState] = useState<'loading' | 'open' | 'closed'>('loading');
  const [problem, setProblem] = useState('');
  const [name, setName] = useState('');
  usePageMeta('Script review – HookLab.AI', '/review');

  useEffect(() => {
    if (hash) void navigate('/review', { replace: true });
  }, [hash, navigate]);

  const load = useCallback(async (): Promise<void> => {
    if (!token) return setState('closed');
    try {
      const answer = await openReview(token);
      setProblem('');
      setReview(answer);
      setState(answer ? 'open' : 'closed');
      setName((typed) => typed || answer?.client || '');
    } catch (error) {
      setProblem(linkMessage(error));
    }
  }, [token]);
  useEffect(() => {
    void load();
    // The team may have changed the text or answered while this was away.
    const onShow = (): void => {
      if (document.visibilityState === 'visible') void load();
    };
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, [load]);

  /** Sends something, then shows what the team has now. A problem in words. */
  const send = async (run: () => Promise<Answer>): Promise<string | null> => {
    if (!name.trim()) {
      document.getElementById('review-name')?.focus();
      return 'Write your name at the top first.';
    }
    try {
      const answer = await run();
      await load();
      return answer === 'saved' ? null : refusals[answer];
    } catch (error) {
      return linkMessage(error);
    }
  };

  if (state === 'closed') {
    return (
      <Frame>
        <h1 className="font-display text-[1.75rem] font-semibold leading-tight">
          This link doesn't open anything
        </h1>
        <p className="mt-2 max-w-[60ch] text-sm leading-6 text-secondary">
          It may have ended, been turned off, or be missing its last part. Open
          the whole link from the message again, or ask the person who sent it
          for a new one.
        </p>
      </Frame>
    );
  }
  if (!review || !token) {
    return (
      <Frame>
        {problem ? (
          <Notice
            action={
              <button
                type="button"
                onClick={() => void load()}
                className={quietButton}
              >
                Try again
              </button>
            }
          >
            {problem}
          </Notice>
        ) : (
          <SkeletonRows label="Opening the review" />
        )}
      </Frame>
    );
  }

  const { scripts, project } = review;
  const title = project?.title ?? scripts[0]?.title ?? 'Script';
  const mayAnswer = review.canComment || review.canApprove;
  return (
    <Frame>
      <h1 className="break-words font-display text-[1.75rem] font-semibold leading-tight tracking-[-0.01em]">
        {title}
      </h1>
      <p className="mt-2 max-w-[65ch] break-words text-sm leading-6 text-secondary">
        {review.team} shares{' '}
        {project ? 'the scripts for this video' : 'this script'} with{' '}
        {review.client}. The link works until{' '}
        {describeDay(toDay(new Date(review.expiresAt)))}. What you send here is
        seen by the team.
      </p>
      {project?.hook ? (
        <p className="mt-5 max-w-[65ch] text-sm leading-6 text-secondary">
          It opens with
          <span className="mt-0.5 block break-words text-lg font-medium leading-7 text-primary">
            “{project.hook}”
          </span>
        </p>
      ) : null}
      {mayAnswer ? (
        <div className="mt-6 max-w-xs">
          <label
            htmlFor="review-name"
            className="mb-2 block text-sm font-medium text-secondary"
          >
            Your name
          </label>
          <input
            id="review-name"
            type="text"
            autoComplete="name"
            value={name}
            maxLength={teamLimits.clientName}
            onChange={(event) => setName(event.target.value)}
            className={field}
          />
        </div>
      ) : null}
      {problem ? (
        <div className="mt-6">
          <Notice>{problem}</Notice>
        </div>
      ) : null}

      {scripts.length === 0 ? (
        <p className="mt-10 text-sm leading-6 text-secondary">
          There is no script in this project yet. Come back later with the same
          link.
        </p>
      ) : null}
      {scripts.map((script) => (
        <article
          key={script.id}
          aria-labelledby={`script-${script.id}`}
          className="mt-10 border-t border-white/10 pt-8"
        >
          <h2 id={`script-${script.id}`} className={sectionTitle}>
            {scripts.length === 1 && !project ? 'The script' : script.title}
          </h2>
          <p className="mb-6 mt-1 text-sm leading-6 text-secondary">
            {script.platform}, {script.language}, planned for {script.seconds}{' '}
            seconds
          </p>
          <SceneTexts scenes={script.scenes} />
          {review.canApprove ? (
            <Decision
              script={script}
              onDecide={(decision, message) =>
                send(() =>
                  decideOnReview(token, {
                    author: name.trim(),
                    scriptId: script.id,
                    decision,
                    message,
                    seenText: script.textHash,
                  }),
                )
              }
            />
          ) : null}
          <Conversation
            label="Comments on this script"
            review={review}
            scenes={script.scenes}
            comments={review.comments.filter(
              ({ scriptId }) => scriptId === script.id,
            )}
            onSend={(body, sceneId) =>
              send(() =>
                commentOnReview(token, {
                  author: name.trim(),
                  body,
                  scriptId: script.id,
                  sceneId,
                }),
              )
            }
          />
        </article>
      ))}
      {project ? (
        <div className="mt-10 border-t border-white/10">
          <Conversation
            label="Comments on the project"
            review={review}
            comments={review.comments.filter(({ scriptId }) => !scriptId)}
            onSend={(body) =>
              send(() => commentOnReview(token, { author: name.trim(), body }))
            }
          />
        </div>
      ) : null}
    </Frame>
  );
}
