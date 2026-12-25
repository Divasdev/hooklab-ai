import { useId, useRef, useState, type FormEvent } from 'react';

import { useAccountId } from '../../hooks/useAccountData';
import { useComments, useTeamWork } from '../../hooks/useTeamWork';
import { useCan, useNames } from '../../hooks/useTeams';
import { teamProblem } from '../../services/teamService';
import type { Scene } from '../../types/scripts';
import {
  teamLimits,
  type TeamComment,
  type WorkTarget,
} from '../../types/teams';
import { describeTime } from '../../utils/projects';
import { showToast } from '../../utils/toast';
import {
  field,
  quietButton,
  secondaryButton,
  sectionTitle,
  textArea,
} from '../styles';
import { Field } from '../ui/Field';
import { SkeletonRows } from '../ui/Skeleton';
import { LoadProblem } from './LoadProblem';

const fail = (error: unknown): void =>
  void showToast(teamProblem(error), { tone: 'problem' });

/** The talk about one project or script, inside the team and with clients. */
export function Comments({
  target,
  scenes,
}: {
  target: WorkTarget;
  /** Of the script, so a comment can say which scene it means. */
  scenes?: Pick<Scene, 'id'>[];
}) {
  const comments = useComments(target);
  const { comment, settle, removeComment } = useTeamWork();
  const userId = useAccountId();
  const can = useCan();
  const who = useNames();
  const titleId = useId();
  const [body, setBody] = useState('');
  const [scene, setScene] = useState('');
  const [answering, setAnswering] = useState<TeamComment | null>(null);
  const [showSettled, setShowSettled] = useState(false);
  const [problem, setProblem] = useState('');
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const open = comments.data?.filter(({ resolvedAt }) => !resolvedAt) ?? [];
  const settled = comments.data?.filter(({ resolvedAt }) => resolvedAt) ?? [];
  const nameOf = ({ authorId, guestName }: TeamComment): string =>
    guestName ? `${guestName} (client)` : who(authorId);

  const send = (event: FormEvent): void => {
    event.preventDefault();
    if (!body.trim()) return setProblem('Write your comment first.');
    comment.mutate(
      {
        target,
        body: body.trim(),
        sceneId: (answering ? answering.sceneId : scene) || null,
        linkId: answering?.linkId ?? null,
      },
      {
        onError: (error) => setProblem(teamProblem(error)),
        onSuccess: () => {
          setBody('');
          setScene('');
          setAnswering(null);
        },
      },
    );
  };

  const row = (item: TeamComment) => {
    const at = scenes?.findIndex(({ id }) => id === item.sceneId) ?? -1;
    const place =
      at >= 0
        ? `Scene ${at + 1}`
        : item.sceneId
          ? 'A scene that is gone'
          : null;
    const mayDelete =
      can('comment.removeAny') || (item.authorId && item.authorId === userId);
    return (
      <li key={item.id} className="py-3">
        <p className="text-xs leading-5 text-secondary">
          <span className="font-medium text-primary">{nameOf(item)}</span>
          {place ? `, ${place}` : ''}, {describeTime(item.createdAt)}
          {item.linkId && !item.guestName ? '. The client sees this' : ''}
        </p>
        <p className="mt-0.5 max-w-[68ch] whitespace-pre-wrap break-words text-sm leading-6 text-primary">
          {item.body}
        </p>
        <div className="-mx-2 flex flex-wrap">
          {item.guestName && item.linkId && can('comment.reply') ? (
            <button
              type="button"
              onClick={() => {
                setAnswering(item);
                inputRef.current?.focus();
              }}
              className={quietButton}
            >
              Answer
            </button>
          ) : null}
          {can('comment.resolve') ? (
            <button
              type="button"
              disabled={settle.isPending}
              onClick={() =>
                settle.mutate(
                  { id: item.id, settled: !item.resolvedAt },
                  { onError: fail },
                )
              }
              className={quietButton}
            >
              {item.resolvedAt ? 'Open again' : 'Settle'}
            </button>
          ) : null}
          {mayDelete ? (
            <button
              type="button"
              aria-label={`Delete the comment by ${nameOf(item)}`}
              disabled={removeComment.isPending}
              onClick={() =>
                removeComment.mutate(item.id, {
                  onError: fail,
                  onSuccess: () => showToast('Comment deleted.'),
                })
              }
              className={quietButton}
            >
              Delete
            </button>
          ) : null}
        </div>
      </li>
    );
  };

  return (
    <section aria-labelledby={titleId} className="min-w-0">
      <h2 id={titleId} className={`${sectionTitle} mb-2`}>
        Comments
      </h2>
      {comments.isPending ? (
        <SkeletonRows rows={2} label="Loading the comments" />
      ) : !comments.data ? (
        <LoadProblem query={comments} />
      ) : (
        <>
          {open.length > 0 ? (
            <ul className="divide-y divide-white/10">{open.map(row)}</ul>
          ) : null}
          {settled.length > 0 ? (
            <button
              type="button"
              aria-expanded={showSettled}
              onClick={() => setShowSettled(!showSettled)}
              className={`${quietButton} -mx-2`}
            >
              {showSettled ? 'Hide' : 'Show'} {settled.length} settled
            </button>
          ) : null}
          {showSettled ? (
            <ul className="divide-y divide-white/10">{settled.map(row)}</ul>
          ) : null}
        </>
      )}
      <form noValidate onSubmit={send} className="mt-3 max-w-[68ch] space-y-3">
        <Field
          label={
            answering ? `Answer to ${answering.guestName}` : 'Add a comment'
          }
          hint={
            answering
              ? 'They see this on their review page, under the name of the team.'
              : undefined
          }
          error={problem}
          count={{ length: body.length, max: teamLimits.comment }}
        >
          {(control) => (
            <textarea
              {...control}
              ref={inputRef}
              rows={2}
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
          {scenes && scenes.length > 1 && !answering ? (
            <select
              aria-label="What the comment is about"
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
          <button
            type="submit"
            disabled={comment.isPending}
            className={secondaryButton}
          >
            {comment.isPending
              ? 'Sending…'
              : answering
                ? 'Send answer'
                : 'Comment'}
          </button>
          {answering ? (
            <button
              type="button"
              onClick={() => setAnswering(null)}
              className={quietButton}
            >
              Cancel
            </button>
          ) : null}
        </div>
      </form>
    </section>
  );
}
