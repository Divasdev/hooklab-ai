import { Check } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';

import { useReviews, useTeamWork } from '../../hooks/useTeamWork';
import { useCan, useNames } from '../../hooks/useTeams';
import { useScript } from '../../hooks/useScripts';
import { teamProblem } from '../../services/teamService';
import {
  teamLimits,
  type Review,
  type ReviewDecision,
} from '../../types/teams';
import { describeTime } from '../../utils/projects';
import {
  primaryButton,
  quietButton,
  secondaryButton,
  sectionTitle,
  textArea,
} from '../styles';
import { Dialog } from '../ui/Dialog';
import { Field } from '../ui/Field';
import { SkeletonRows } from '../ui/Skeleton';
import { LoadProblem } from './LoadProblem';
import { SceneTexts } from './SceneTexts';

/** One request or decision. Whether it is about today's words is said too. */
function ReviewLine({
  review,
  isCurrent,
  who,
  onRead,
}: {
  review: Review;
  isCurrent: boolean;
  who: (id: string | null) => string;
  onRead: () => void;
}) {
  const name = review.guestName
    ? `${review.guestName} (client)`
    : who(review.status === 'waiting' ? review.askedBy : review.decidedBy);
  const said = {
    waiting: 'asked for a review',
    approved: 'approved this',
    changes: 'asked for changes',
  }[review.status];
  const note = review.status === 'waiting' ? review.askedNote : review.note;
  return (
    <div className="text-sm leading-6">
      <p
        className={
          review.status === 'approved' && isCurrent
            ? 'text-cyan'
            : review.status === 'changes' && isCurrent
              ? 'text-amber'
              : 'text-primary'
        }
      >
        {review.status === 'approved' && isCurrent ? (
          <Check
            size={16}
            aria-hidden="true"
            className="mr-1.5 inline-block align-[-3px]"
          />
        ) : null}
        <span className="break-words">
          {name} {said}
        </span>{' '}
        <span className="text-xs text-secondary">
          {describeTime(review.decidedAt ?? review.createdAt)}
        </span>
      </p>
      {note ? (
        <p className="whitespace-pre-wrap break-words text-secondary">
          “{note}”
        </p>
      ) : null}
      {isCurrent ? null : (
        <p className="text-amber">
          {review.status === 'waiting'
            ? 'The text has changed since they asked.'
            : 'Out of date: the text has changed since.'}{' '}
          <button
            type="button"
            onClick={onRead}
            className="min-h-6 text-secondary underline underline-offset-4 transition-colors hover:text-cyan focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber"
          >
            Read the text from then
          </button>
        </p>
      )}
    </div>
  );
}

/**
 * Asking for a review and deciding. A decision belongs to the words it was made
 * about: the hash of the text on this screen goes along, and the database
 * refuses when someone saved another text meanwhile.
 */
export function ReviewPanel({
  scriptId,
  isSaved,
}: {
  scriptId: string;
  /** False while the editor holds words that aren't stored yet. */
  isSaved: boolean;
}) {
  const reviews = useReviews(scriptId);
  const script = useScript(scriptId);
  const { askReview, decide } = useTeamWork();
  const can = useCan();
  const who = useNames();
  const titleId = useId();
  const [writing, setWriting] = useState<'ask' | 'changes' | null>(null);
  const [message, setMessage] = useState('');
  const [problem, setProblem] = useState('');
  const [reading, setReading] = useState<Review | null>(null);

  const hash = script.data?.textHash;
  const [latest, ...earlier] = reviews.data ?? [];
  const isCurrent = (review: Review): boolean => review.textHash === hash;
  const waiting = latest?.status === 'waiting';
  const isApproved = latest?.status === 'approved' && isCurrent(latest);
  const busy = askReview.isPending || decide.isPending;

  const start = (what: typeof writing): void => {
    setWriting(what);
    setMessage('');
    setProblem('');
  };
  const onError = (error: unknown): void => setProblem(teamProblem(error));
  const ask = (): void =>
    askReview.mutate(
      { scriptId, message: message.trim() },
      { onError, onSuccess: () => start(null) },
    );
  const choose = (decision: ReviewDecision): void => {
    if (!hash) return;
    if (decision === 'changes' && !message.trim()) {
      return setProblem('Write what should change.');
    }
    decide.mutate(
      {
        scriptId,
        decision,
        message: decision === 'changes' ? message.trim() : '',
        seenText: hash,
      },
      {
        onError,
        onSuccess: (answer) => {
          if (answer === 'saved') return start(null);
          void script.refetch();
          setProblem(
            'Someone changed the text meanwhile. Read it again, then decide.',
          );
        },
      },
    );
  };

  let form: ReactNode = null;
  if (writing) {
    form = (
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (writing === 'ask') ask();
          else choose('changes');
        }}
        className="mt-3"
      >
        <Field
          label={writing === 'ask' ? 'A note for them' : 'What should change?'}
          optional={writing === 'ask'}
          error={problem}
          count={{ length: message.length, max: teamLimits.note }}
        >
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
          <button
            type="submit"
            disabled={busy || !isSaved}
            className={secondaryButton}
          >
            {busy
              ? 'Sending…'
              : writing === 'ask'
                ? 'Ask for a review'
                : 'Send'}
          </button>
          <button
            type="button"
            onClick={() => start(null)}
            className={quietButton}
          >
            Cancel
          </button>
        </div>
      </form>
    );
  }

  return (
    <section aria-labelledby={titleId} className="min-w-0">
      <h2 id={titleId} className={`${sectionTitle} mb-2`}>
        Review
      </h2>
      {reviews.isPending ? (
        <SkeletonRows rows={1} label="Loading the reviews" />
      ) : !reviews.data ? (
        <LoadProblem query={reviews} />
      ) : (
        <>
          <div role="status">
            {latest ? (
              <ReviewLine
                review={latest}
                isCurrent={isCurrent(latest)}
                who={who}
                onRead={() => setReading(latest)}
              />
            ) : (
              <p className="text-sm leading-6 text-secondary">
                Nobody has reviewed this text yet.
              </p>
            )}
          </div>
          {form ?? (
            <>
              <div className="mt-3 flex flex-wrap gap-2">
                {can('review.decide') && !isApproved ? (
                  <button
                    type="button"
                    disabled={busy || !isSaved || !hash}
                    onClick={() => choose('approved')}
                    className={waiting ? primaryButton : secondaryButton}
                  >
                    <Check size={16} aria-hidden="true" />
                    Approve
                  </button>
                ) : null}
                {can('review.decide') ? (
                  <button
                    type="button"
                    disabled={busy || !isSaved || !hash}
                    onClick={() => start('changes')}
                    className={secondaryButton}
                  >
                    Ask for changes
                  </button>
                ) : null}
                {can('review.ask') && !isApproved ? (
                  <button
                    type="button"
                    disabled={busy || !isSaved}
                    onClick={() => start('ask')}
                    className={
                      can('review.decide') ? quietButton : secondaryButton
                    }
                  >
                    {waiting ? 'Ask again' : 'Ask for a review'}
                  </button>
                ) : null}
              </div>
              {problem ? (
                <p role="alert" className="mt-2 text-sm leading-6 text-amber">
                  {problem}
                </p>
              ) : null}
            </>
          )}
          {earlier.length > 0 ? (
            <details className="mt-3">
              <summary className={`${quietButton} -mx-2 cursor-pointer`}>
                Earlier: {earlier.length}
              </summary>
              <div className="mt-1 space-y-3">
                {earlier.map((review) => (
                  <ReviewLine
                    key={review.id}
                    review={review}
                    isCurrent={isCurrent(review)}
                    who={who}
                    onRead={() => setReading(review)}
                  />
                ))}
              </div>
            </details>
          ) : null}
        </>
      )}
      {reading ? (
        <Dialog
          title={`“${reading.text.title}”, as it was`}
          onClose={() => setReading(null)}
        >
          <SceneTexts scenes={reading.text.scenes} />
        </Dialog>
      ) : null}
    </section>
  );
}
