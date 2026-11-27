'use client';

// milestone_tracker: one reward milestone at a glance: progress toward its threshold (spend or transaction count), what
// is left, when the window ends, and what it pays.

import React from 'react';

import { concealMoney } from '@/components/ds/Conceal/concealMoney';
import { ProgressBar } from '@/components/ds/ProgressBar/ProgressBar';
import { StatusWord } from '@/components/ds/StatusWords/StatusWords';
import { Text } from '@/components/ds/Text/Text';
import { BuiltinNote } from '@/features/dashboards/builtins/BuiltinParts';
import { stringParam } from '@/features/dashboards/builtins/subtitlesModel';
import type { BuiltinBodyProps } from '@/features/dashboards/builtins/types';
import { formatCount, formatDate, formatMoney } from '@/lib/format';
import { useMilestoneTracker } from '@/lib/query/hooks/useRewardTrackers';
import type { MilestoneTracker } from '@/lib/rewardTrackers.types';

import { capPercent, hasTotal, nativeAmountText } from '../reward-trackers/trackerModel';
import { EndsLine, FallbackNote, statusNote, TrackerError } from '../reward-trackers/TrackerParts';
import { MilestoneTrackerSkeleton } from './MilestoneTrackerSkeleton';

/** A progress figure: money for a spend milestone, a count for a transaction-count one. */
function basisText(m: MilestoneTracker, value: number | null | undefined): string {
  if (value == null) return '';
  return m.basis === 'TXN_COUNT' ? formatCount(value) : formatMoney(value);
}

function Reached({ m }: { m: MilestoneTracker }) {
  return (
    <Text variant="caption" tone="ink-3" as="div" data-testid="milestone-tracker-reached">
      <StatusWord tone="success">Reached</StatusWord>
      {m.payoutDate ? ` · Pays on ${formatDate(m.payoutDate, 'list')}` : ''}
    </Text>
  );
}

export function MilestoneTrackerBody({ params, className }: BuiltinBodyProps) {
  const milestoneId = stringParam(params, 'milestoneId');
  const { data: m, isLoading, error, refetch } = useMilestoneTracker(milestoneId);

  let body: React.ReactNode;
  if (isLoading && !m) {
    body = <MilestoneTrackerSkeleton />;
  } else if (error && !m) {
    body = <TrackerError error={error} onRetry={() => void refetch()} />;
  } else if (!m || m.status === 'GONE') {
    body = <BuiltinNote>{statusNote('milestone', 'GONE')}</BuiltinNote>;
  } else if (m.status === 'ENDED' || m.status === 'NOT_STARTED') {
    body = (
      <div className="flex flex-col gap-space-2">
        <Text variant="body-strong" as="div">
          {m.name}
        </Text>
        <BuiltinNote>{statusNote('milestone', m.status)}</BuiltinNote>
      </div>
    );
  } else {
    const pays = m.payoutType === 'CASH_VALUE' && m.payoutValue != null ? nativeAmountText(m.payoutValue, m.rewardType === 'POINTS' ? 'POINTS' : 'RUPEES', m.payoutValueInr) : null;
    body = (
      <div className="flex flex-col gap-space-6" data-testid="milestone-tracker">
        <Text variant="body-strong" as="div">
          {m.name}
        </Text>
        {m.progress != null ? (
          <Text variant="figure" as="div">
            {concealMoney(m.threshold != null ? `${basisText(m, m.progress)} of ${basisText(m, m.threshold)}` : basisText(m, m.progress))}
          </Text>
        ) : null}
        {m.progress != null && hasTotal(m.threshold) ? <ProgressBar value={capPercent(m.progress, m.threshold)} /> : null}
        {m.achieved ? (
          <Reached m={m} />
        ) : (
          <>
            {m.remaining != null ? (
              <Text variant="caption" tone="ink-3" as="div" data-testid="milestone-tracker-togo">
                {concealMoney(`${basisText(m, m.remaining)} to go`)}
              </Text>
            ) : null}
            <EndsLine windowEnd={m.windowEnd} daysLeft={m.daysLeft} />
          </>
        )}
        {pays ? (
          <Text variant="caption" tone="ink-3" as="div" data-testid="milestone-tracker-pays">
            {concealMoney(`Pays ${pays}`)}
          </Text>
        ) : null}
        <FallbackNote fallback={m.fallback} />
      </div>
    );
  }
  return (
    <div className={className} data-testid="milestone-tracker-widget">
      {body}
    </div>
  );
}
