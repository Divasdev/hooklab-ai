import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { cloudKeys } from '../lib/queryClient';
import {
  BillingError,
  cancelSubscription,
  checkSubscription,
  loadBilling,
  startSubscription,
} from '../services/billingService';
import type { BillingOverview } from '../types/billing';
import { refreshAccount } from '../utils/account';
import { useAccountId } from './useAccountData';

const isWaiting = (billing: BillingOverview | undefined): boolean =>
  billing?.subscriptions.some(({ state }) => state === 'unpaid') ?? false;

/** Prices for everyone; subscriptions and payments for whoever is signed in. */
export const useBilling = () => {
  const userId = useAccountId();
  const query = useQuery({
    queryKey: cloudKeys.billing(userId),
    queryFn: loadBilling,
    retry: (failures, error) =>
      failures < 2 &&
      error instanceof BillingError &&
      ['offline', 'unavailable'].includes(error.problem),
    // Coming back from the payment page, the news should be there.
    refetchOnWindowFocus: 'always',
    // While a payment is expected, look every few seconds. Only a visible page.
    refetchInterval: ({ state }) => (isWaiting(state.data) ? 4000 : false),
  });

  // The limits of the plan are shown all over the app.
  const standing = query.data?.subscriptions
    .map(({ id, proUntil }) => `${id} ${proUntil}`)
    .join();
  useEffect(() => {
    if (standing !== undefined && userId) void refreshAccount();
  }, [standing, userId]);
  return query;
};

const useBillingStep = <TInput>(
  step: (input: TInput) => Promise<BillingOverview>,
) => {
  const userId = useAccountId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: step,
    onSuccess: (billing) =>
      client.setQueryData(cloudKeys.billing(userId), billing),
  });
};
export const useCancelSubscription = () => useBillingStep(cancelSubscription);
export const useCheckSubscription = () => useBillingStep(checkSubscription);

export const useStartSubscription = () => {
  const userId = useAccountId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: startSubscription,
    onSettled: () =>
      client.invalidateQueries({ queryKey: cloudKeys.billing(userId) }),
  });
};
