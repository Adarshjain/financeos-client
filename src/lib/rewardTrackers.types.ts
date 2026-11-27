// The batched reward-tracker read (POST /rewards/trackers) behind the four rewards dashboard widgets.

import type { components } from '@/lib/api/schema';

type Schemas = components['schemas'];

export type RewardTrackersRequest = Schemas['RewardTrackersRequest'];
export type RewardTrackersResponse = Schemas['RewardTrackersResponse'];
export type RuleTracker = Schemas['RuleTrackerResponse'];
export type RuleTrackerCap = Schemas['RuleTrackerCap'];
export type MilestoneTracker = Schemas['MilestoneTrackerResponse'];
export type CapTracker = Schemas['CapTrackerResponse'];
export type RewardTotalTracker = Schemas['RewardTotalTrackerResponse'];
export type RewardTotalCard = Schemas['RewardTotalCard'];
export type TrackerCapUsage = Schemas['TrackerCapUsage'];

export type TrackerStatus = 'OK' | 'GONE' | 'NOT_STARTED' | 'ENDED';

/** One thing a widget asks the batched endpoint for. */
export type TrackerItem =
  | { kind: 'rule'; id: string }
  | { kind: 'milestone'; id: string }
  | { kind: 'cap'; id: string }
  | { kind: 'total'; period: string; accountId?: string | null };

export interface TrackerResultByKind {
  rule: RuleTracker;
  milestone: MilestoneTracker;
  cap: CapTracker;
  total: RewardTotalTracker;
}

/** The most items one request may carry. */
export const MAX_TRACKER_ITEMS = 50;
