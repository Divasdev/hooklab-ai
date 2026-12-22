import { Link } from 'react-router-dom';

import { creatorLabels } from '../data/creators';
import type { CreatorProfile } from '../types/creator';
import { textLink } from './styles';

interface ProfileLineProps {
  profile: CreatorProfile;
  /** Where to return after editing. */
  from: string;
}

/** Who the page is written for, with the way to change it. */
export function ProfileLine({ profile, from }: ProfileLineProps) {
  return (
    <p>
      {[
        profile.niche || creatorLabels[profile.type],
        profile.platform,
        profile.language,
      ].join(' · ')}{' '}
      <Link
        to="/app/setup"
        state={{ from }}
        className={`${textLink} -my-3 ml-1 inline-flex min-h-11 items-center`}
      >
        Change
      </Link>
    </p>
  );
}
