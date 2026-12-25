import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import { dealPath } from '../../config/routes';
import { useDealWorkspace } from '../../hooks/useDealWorkspace';
import { cloudKeys } from '../../lib/queryClient';
import { findDealTeam } from '../../services/dealService';
import { OtherWorkspace } from '../team/OtherWorkspace';
import { SkeletonRows } from '../ui/Skeleton';

/** For a deal that isn't in the open workspace: it may be in another one. */
export function DealElsewhere({
  dealId,
  children,
}: {
  dealId: string;
  /** Shown when there is no such deal anywhere. */
  children: ReactNode;
}) {
  const { id, team } = useDealWorkspace();
  const { data, isPending } = useQuery({
    queryKey: [...cloudKeys.deals(id), 'elsewhere', dealId],
    queryFn: () => findDealTeam(dealId),
  });
  if (isPending) return <SkeletonRows label="Looking for the deal" />;
  return data && data.team !== team ? (
    <OtherWorkspace teamId={data.team} to={dealPath(dealId)} />
  ) : (
    children
  );
}
