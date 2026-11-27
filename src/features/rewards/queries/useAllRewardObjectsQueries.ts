'use client';

import { useQuery } from '@tanstack/react-query';

import { loadAllRewardCapBuckets, loadAllRewardMilestones, loadAllRewardRules } from '@/features/rewards/rewardActions';
import { unwrapAction } from '@/lib/actionResult';
import { keys } from '@/lib/query/keys';

/** A reward object as the widget params form lists it: its id and name, and the card that owns it. */
export interface RewardObjectItem {
  id: string;
  name: string;
  accountId: string;
}

/** One request for every rule of the user, across cards. */
export function useAllRewardRules() {
  return useQuery({ queryKey: keys.rewards.allRules(), queryFn: () => unwrapAction(loadAllRewardRules()) });
}

export function useAllRewardMilestones() {
  return useQuery({ queryKey: keys.rewards.allMilestones(), queryFn: () => unwrapAction(loadAllRewardMilestones()) });
}

export function useAllRewardCapBuckets() {
  return useQuery({ queryKey: keys.rewards.allCapBuckets(), queryFn: () => unwrapAction(loadAllRewardCapBuckets()) });
}
