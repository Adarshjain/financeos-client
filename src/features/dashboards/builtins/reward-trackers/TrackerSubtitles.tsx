'use client';

// The reward tracker widgets' subtitles: the card's name, then the window as a date range. Plain text, since the frame's
// Widget header styles the line; the data is the widget body's own query (same key), so it is read once.

import React from 'react';

import { cardNameText } from '@/features/dashboards/builtins/subtitlesModel';
import { optionLabel } from '@/features/dashboards/params/paramsModel';
import { useAccounts } from '@/lib/query/hooks/useAccounts';
import { useCapTracker, useMilestoneTracker, useRuleTracker } from '@/lib/query/hooks/useRewardTrackers';

import { windowRangeText } from './trackerModel';

interface Windowed {
  status: string;
  accountName?: string | null;
  windowStart?: string | null;
  windowEnd?: string | null;
}

function line(t: Windowed | undefined): string | null {
  if (!t || t.status === 'GONE') return null;
  return [t.accountName, windowRangeText(t.windowStart, t.windowEnd)].filter(Boolean).join(' · ') || null;
}

export function RuleTrackerSubtitle({ id }: { id: string }) {
  return <>{line(useRuleTracker(id).data)}</>;
}

export function MilestoneTrackerSubtitle({ id }: { id: string }) {
  return <>{line(useMilestoneTracker(id).data)}</>;
}

export function CapTrackerSubtitle({ id }: { id: string }) {
  return <>{line(useCapTracker(id).data)}</>;
}

/** The rewards total's subtitle: the period, then the picked card ("All cards" when none). */
export function RewardsTotalSubtitle({ period, accountId }: { period: string; accountId: string | null }) {
  const { data: accounts } = useAccounts(undefined, { enabled: Boolean(accountId) });
  return <>{[optionLabel(period), accountId ? cardNameText(accounts, accountId) : 'All cards'].join(' · ')}</>;
}
