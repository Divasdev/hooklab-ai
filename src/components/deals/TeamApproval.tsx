import type { ReactNode } from 'react';

import { useReviews } from '../../hooks/useTeamWork';
import type { Script } from '../../types/scripts';

/** In a team: whether someone approved the script, as it is worded now. */
export function TeamApproval({
  script,
  children,
}: {
  script: Script;
  /** Shown while nobody was asked. */
  children: ReactNode;
}) {
  const { data } = useReviews(script.id);
  const latest = data?.[0];
  if (!latest) return children;
  const isCurrent = latest.textHash === script.textHash;
  const text =
    latest.status === 'waiting'
      ? 'Waiting for a review'
      : latest.status === 'changes'
        ? 'Changes asked for'
        : isCurrent
          ? 'Approved by the team'
          : 'Changed since it was approved';
  return (
    <span
      className={`text-xs ${latest.status === 'approved' && isCurrent ? 'font-medium text-cyan' : 'text-secondary'}`}
    >
      {text}
    </span>
  );
}
