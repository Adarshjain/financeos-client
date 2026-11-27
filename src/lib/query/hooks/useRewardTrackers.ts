'use client';

// The reward tracker widgets' data: each widget reads its own item of the batched endpoint through React Query, under
// `keys.rewards.tracker(...)`, so the rewards invalidations (and a money change) refresh the tiles.

import { useQuery } from '@tanstack/react-query';

import { keys } from '@/lib/query/keys';
import { loadRewardTracker } from '@/lib/query/rewardTrackerBatcher';

export function useRuleTracker(id: string | null) {
  return useQuery({
    queryKey: keys.rewards.tracker('rule', id ?? ''),
    queryFn: () => loadRewardTracker({ kind: 'rule', id: id! }),
    enabled: Boolean(id),
  });
}

export function useMilestoneTracker(id: string | null) {
  return useQuery({
    queryKey: keys.rewards.tracker('milestone', id ?? ''),
    queryFn: () => loadRewardTracker({ kind: 'milestone', id: id! }),
    enabled: Boolean(id),
  });
}

export function useCapTracker(id: string | null) {
  return useQuery({
    queryKey: keys.rewards.tracker('cap', id ?? ''),
    queryFn: () => loadRewardTracker({ kind: 'cap', id: id! }),
    enabled: Boolean(id),
  });
}

export function useRewardsTotalTracker(period: string, accountId: string | null) {
  return useQuery({
    queryKey: keys.rewards.tracker('total', { period, accountId: accountId ?? null }),
    queryFn: () => loadRewardTracker({ kind: 'total', period, accountId }),
  });
}
