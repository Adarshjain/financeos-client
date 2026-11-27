// Builders for the reward tracker bodies' tests: invented names and round amounts.

import type { CapTracker, MilestoneTracker, RewardTotalTracker, RuleTracker } from '@/lib/rewardTrackers.types';

export const rule = (over: Partial<RuleTracker> = {}): RuleTracker => ({
  id: 'r1',
  status: 'OK',
  accountId: 'a1',
  accountName: 'Test Card',
  name: 'Dining 5%',
  activeFrom: '2026-01-01',
  activeTo: null,
  windowType: 'CALENDAR_MONTH',
  windowStart: '2026-11-01',
  windowEnd: '2026-11-30',
  fallback: null,
  daysLeft: 12,
  spend: 20000,
  earned: 1000,
  unit: 'RUPEES',
  pointValueInr: null,
  earnedValueInr: 1000,
  ...over,
});

export const milestone = (over: Partial<MilestoneTracker> = {}): MilestoneTracker => ({
  id: 'm1',
  status: 'OK',
  accountId: 'a1',
  accountName: 'Test Card',
  name: 'Annual bonus',
  windowType: 'CALENDAR_YEAR',
  windowStart: '2026-01-01',
  windowEnd: '2026-12-31',
  fallback: null,
  daysLeft: 40,
  basis: 'SPEND',
  threshold: 300000,
  progress: 150000,
  remaining: 150000,
  achieved: false,
  payoutType: 'CASH_VALUE',
  rewardType: 'CASH',
  payoutValue: 2000,
  payoutValueInr: 2000,
  payoutDate: null,
  ...over,
});

export const cap = (over: Partial<CapTracker> = {}): CapTracker => ({
  id: 'c1',
  status: 'OK',
  accountId: 'a1',
  accountName: 'Test Card',
  name: 'Online cap',
  unit: 'RUPEES',
  cap: 1000,
  window: 'CALENDAR_MONTH',
  windowStart: '2026-11-01',
  windowEnd: '2026-11-30',
  fallback: null,
  daysLeft: 12,
  ruleNames: ['Online 5%', 'Travel 3%'],
  usage: [{ used: 800, remaining: 200 }],
  ...over,
});

export const total = (over: Partial<RewardTotalTracker> = {}): RewardTotalTracker => ({
  period: 'current_fy',
  status: 'OK',
  accountId: null,
  accountName: null,
  from: '2026-04-01',
  to: '2027-03-31',
  valueInr: 12000,
  cashInr: 12000,
  cards: [{ accountId: 'a1', accountName: 'Test Card', cashInr: 12000, points: 0, valueInr: 12000 }],
  ...over,
});
