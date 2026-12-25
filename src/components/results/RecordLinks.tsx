import { useState } from 'react';
import { Link } from 'react-router-dom';

import type { PostedVideo } from '../../types/results';
import { resultsPath } from '../../utils/resultsPath';
import { quietButton, textLink } from '../styles';

const shown = 3;

/** The videos a sentence rests on, so the creator can look for themselves. */
export function RecordLinks({
  videos,
  label = 'See',
}: {
  videos: readonly PostedVideo[];
  label?: string;
}) {
  const [all, setAll] = useState(false);
  if (videos.length === 0) return null;
  // "and 1 more" takes the place that one would need.
  const visible =
    all || videos.length <= shown + 1 ? videos : videos.slice(0, shown);
  const left = videos.length - visible.length;
  return (
    <p className="mt-1 break-words text-sm leading-6 text-secondary">
      {label}:{' '}
      {visible.map((video, index) => (
        <span key={video.id}>
          {index > 0 ? ', ' : ''}
          <Link
            to={resultsPath('videos', { video: video.id })}
            className={textLink}
          >
            {video.title}
          </Link>
        </span>
      ))}
      {left > 0 ? (
        <button
          type="button"
          onClick={() => setAll(true)}
          className={`${quietButton} ml-1 underline underline-offset-4`}
        >
          and {left} more
        </button>
      ) : null}
    </p>
  );
}
