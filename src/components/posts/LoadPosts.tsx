import type { ReactNode } from 'react';

import { usePosts } from '../../hooks/usePosts';
import { CloudError, cloudMessage } from '../../services/cloud';
import type { PostSource, PublishSet } from '../../types/publishing';
import { Notice } from '../Notice';
import { secondaryButton } from '../styles';
import { SkeletonRows } from '../ui/Skeleton';

/** Loads the texts of a script or transcript, or says why that didn't work. */
export function LoadPosts({
  source,
  missing,
  children,
}: {
  source: PostSource;
  /** Shown when the transcript doesn't exist. */
  missing?: ReactNode;
  children: (set: PublishSet | null) => ReactNode;
}) {
  const { data, error, isFetching, refetch } = usePosts(source);
  if (data !== undefined) return children(data);
  if (!error) {
    return (
      <div className="mt-6">
        <SkeletonRows label="Loading the post texts" />
      </div>
    );
  }
  if (missing && error instanceof CloudError && error.problem === 'missing') {
    return missing;
  }
  return (
    <div className="mt-5">
      <Notice
        action={
          <button
            type="button"
            disabled={isFetching}
            onClick={() => void refetch()}
            className={secondaryButton}
          >
            {isFetching ? 'Trying…' : 'Try again'}
          </button>
        }
      >
        {cloudMessage(error)}
      </Notice>
    </div>
  );
}
