import { useId, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { scriptsPath } from '../../config/routes';
import { useAccountId } from '../../hooks/useAccountData';
import { useProjects } from '../../hooks/useProjects';
import { useScripts } from '../../hooks/useScripts';
import { useAssignments, useWaitingReviews } from '../../hooks/useTeamWork';
import { useCan, useNames } from '../../hooks/useTeams';
import { describeTime } from '../../utils/projects';
import { sectionTitle } from '../styles';
import { SkeletonRows } from '../ui/Skeleton';
import { ActivityList } from './ActivityList';
import { AssignmentRow } from './Assignments';
import { LoadProblem } from './LoadProblem';

function Block({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="min-w-0">
      <h2 id={id} className={`${sectionTitle} mb-2`}>
        {title}
      </h2>
      {children}
    </section>
  );
}

/** What this person has to do in the team: their tasks and open reviews. */
export function TeamTasks() {
  const userId = useAccountId();
  const can = useCan();
  const who = useNames();
  const assignments = useAssignments();
  const waiting = useWaitingReviews();
  const { data: projects } = useProjects();
  const { data: scripts } = useScripts();
  const mine = assignments.data?.filter(
    ({ assigneeId }) => assigneeId === userId,
  );
  const toReview = can('review.decide')
    ? waiting.data?.flatMap((review) => {
        const script = scripts?.find(({ id }) => id === review.scriptId);
        return script ? [{ review, script }] : [];
      })
    : [];

  return (
    <>
      {toReview?.length ? (
        <Block title="Waiting for your review">
          <ul className="divide-y divide-white/10 border-y border-white/10">
            {toReview.map(({ review, script }) => (
              <li key={review.id} className="py-3">
                <Link
                  to={scriptsPath(true, script.id)}
                  className="line-clamp-2 break-words rounded-sm text-base font-medium text-primary transition-colors hover:text-cyan focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
                >
                  {script.title}
                </Link>
                <p className="mt-0.5 break-words text-sm leading-6 text-secondary">
                  {who(review.askedBy)} asked {describeTime(review.createdAt)}
                  {review.askedNote ? `: “${review.askedNote}”` : ''}
                </p>
              </li>
            ))}
          </ul>
        </Block>
      ) : null}
      {can('assignment.write') ? (
        <Block title="Your tasks">
          {assignments.isPending ? (
            <SkeletonRows rows={2} label="Loading your tasks" />
          ) : !mine ? (
            <LoadProblem query={assignments} />
          ) : mine.length === 0 ? (
            <p className="max-w-[60ch] text-sm leading-6 text-secondary">
              Nothing is assigned to you. Tasks are given on the page of a
              project.
            </p>
          ) : (
            <ul className="divide-y divide-white/10 border-y border-white/10">
              {mine.map((assignment) => (
                <AssignmentRow
                  key={assignment.id}
                  assignment={assignment}
                  projectTitle={
                    projects?.find(({ id }) => id === assignment.projectId)
                      ?.title ?? 'Project'
                  }
                />
              ))}
            </ul>
          )}
        </Block>
      ) : null}
    </>
  );
}

export function TeamNews() {
  return (
    <Block title="Activity">
      <ActivityList count={8} />
    </Block>
  );
}
