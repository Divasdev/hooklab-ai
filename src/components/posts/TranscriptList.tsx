import { Captions } from 'lucide-react';
import { Link } from 'react-router-dom';

import { transcriptPath } from '../../config/routes';
import { useAccountId } from '../../hooks/useAccountData';
import { useTranscripts } from '../../hooks/usePosts';
import { cloudMessage } from '../../services/cloud';
import { describeTime } from '../../utils/projects';
import { Notice } from '../Notice';
import { quietButton, sectionTitle } from '../styles';

/** Post texts that came from a transcript and not from a script. */
export function TranscriptList() {
  const hasAccount = useAccountId() !== '';
  const { data, error, isFetching, refetch } = useTranscripts();
  if (!data && error) {
    return (
      <div className="mt-10">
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
          Your transcripts didn't load. {cloudMessage(error)}
        </Notice>
      </div>
    );
  }
  if (!data?.length) return null;
  return (
    <section className="mt-10">
      <h2 className={`${sectionTitle} mb-3`}>From transcripts</h2>
      <ul className="divide-y divide-white/10 border-y border-white/10">
        {data.map(({ id, title, language, updatedAt }) => (
          <li key={id} className="py-3.5">
            <Link
              to={transcriptPath(hasAccount, id)}
              className="group flex items-start gap-3 rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber"
            >
              <Captions
                size={18}
                aria-hidden="true"
                className="mt-1 shrink-0 text-secondary"
              />
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 break-words text-base font-medium leading-6 text-primary transition-colors group-hover:text-cyan">
                  {title || 'Untitled transcript'}
                </span>
                <span className="mt-0.5 flex flex-wrap gap-x-3 text-xs leading-5 text-secondary">
                  <span>{language}</span>
                  <span>{describeTime(updatedAt)}</span>
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
