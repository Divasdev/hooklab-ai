import { useEffect } from 'react';

import { useOpenWorkspace } from '../../hooks/useTeams';
import { SkeletonRows } from '../ui/Skeleton';

/**
 * A link can lead to work of a workspace that isn't open. It opens that one, so
 * nothing written there is ever saved from the wrong side.
 */
export function OtherWorkspace({
  teamId,
  to,
}: {
  teamId: string | null;
  to: string;
}) {
  const open = useOpenWorkspace();
  useEffect(() => {
    // The pages leave the screen first, which can't happen inside an effect.
    const timer = window.setTimeout(() => open(teamId, to));
    return () => window.clearTimeout(timer);
  }, [open, teamId, to]);
  return <SkeletonRows label="Opening its workspace" />;
}
