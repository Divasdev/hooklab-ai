import { cloudMessage } from '../../services/cloud';
import { Notice } from '../Notice';
import { quietButton } from '../styles';

/** A list that didn't load, with a way to ask again. */
export function LoadProblem({
  query: { error, isFetching, refetch },
}: {
  query: { error: unknown; isFetching: boolean; refetch: () => unknown };
}) {
  return (
    <Notice
      action={
        <button
          type="button"
          disabled={isFetching}
          onClick={() => void refetch()}
          className={quietButton}
        >
          {isFetching ? 'Trying…' : 'Try again'}
        </button>
      }
    >
      {cloudMessage(error)}
    </Notice>
  );
}
