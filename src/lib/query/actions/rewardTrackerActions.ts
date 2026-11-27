'use server';

import { serverApi } from '@/lib/api/server';
import { createDomainAction } from '@/lib/domainApi';
import { action } from '@/lib/observability/action';
import type { RewardTrackersRequest, RewardTrackersResponse } from '@/lib/rewardTrackers.types';

/** The reward trackers the dashboard widgets ask for, in one call. */
export const loadRewardTrackers = action('query.rewards.loadRewardTrackers', createDomainAction(
  { fallbackError: "Couldn't load the reward trackers. Try again." },
  async (body: RewardTrackersRequest): Promise<RewardTrackersResponse> => {
    const { data } = await serverApi.POST('/api/v1/rewards/trackers', { body });
    return data as RewardTrackersResponse;
  },
));
