'use client';

// cap_tracker: one shared reward cap at a glance: how much of it is used (per cardholder when the cap is), what is left,
// which rules draw from it and when its window ends.

import React from 'react';

import { concealMoney } from '@/components/ds/Conceal/concealMoney';
import { ProgressBar } from '@/components/ds/ProgressBar/ProgressBar';
import { StatusWord } from '@/components/ds/StatusWords/StatusWords';
import { Text } from '@/components/ds/Text/Text';
import { BuiltinNote } from '@/features/dashboards/builtins/BuiltinParts';
import { stringParam } from '@/features/dashboards/builtins/subtitlesModel';
import type { BuiltinBodyProps } from '@/features/dashboards/builtins/types';
import { useCapTracker } from '@/lib/query/hooks/useRewardTrackers';

import { capPercent, hasTotal, unitAmountText } from '../reward-trackers/trackerModel';
import { EndsLine, FallbackNote, statusNote, TrackerError } from '../reward-trackers/TrackerParts';
import { CapTrackerSkeleton } from './CapTrackerSkeleton';

export function CapTrackerBody({ params, className }: BuiltinBodyProps) {
  const capBucketId = stringParam(params, 'capBucketId');
  const { data: cap, isLoading, error, refetch } = useCapTracker(capBucketId);

  let body: React.ReactNode;
  if (isLoading && !cap) {
    body = <CapTrackerSkeleton />;
  } else if (error && !cap) {
    body = <TrackerError error={error} onRetry={() => void refetch()} />;
  } else if (!cap || cap.status === 'GONE') {
    body = <BuiltinNote>{statusNote('cap', 'GONE')}</BuiltinNote>;
  } else {
    const ruleNames = (cap.ruleNames ?? []).filter((n): n is string => Boolean(n));
    body = (
      <div className="flex flex-col gap-space-6" data-testid="cap-tracker">
        <Text variant="body-strong" as="div">
          {cap.name}
        </Text>
        {(cap.usage ?? []).map((u, i) => (
          <div key={u.cardholderId ?? i} className="flex flex-col gap-space-4" data-testid="cap-tracker-usage">
            {u.cardholderLabel ? (
              <Text variant="caption" tone="ink-3" as="div">
                {u.cardholderLabel}
              </Text>
            ) : null}
            <Text variant="figure" as="div">
              {concealMoney(cap.cap != null ? `${unitAmountText(u.used, cap.unit)} of ${unitAmountText(cap.cap, cap.unit)}` : unitAmountText(u.used, cap.unit))}
            </Text>
            {hasTotal(cap.cap) ? <ProgressBar value={capPercent(u.used, cap.cap)} /> : null}
            {u.remaining <= 0 ? (
              <Text variant="caption" as="div">
                <StatusWord tone="warning">Cap reached</StatusWord>
              </Text>
            ) : (
              <Text variant="caption" tone="ink-3" as="div">
                {concealMoney(`${unitAmountText(u.remaining, cap.unit)} left`)}
              </Text>
            )}
          </div>
        ))}
        {ruleNames.length > 0 ? (
          <Text variant="caption" tone="ink-3" as="div" data-testid="cap-tracker-rules">
            {`Used by ${ruleNames.join(', ')}`}
          </Text>
        ) : (
          <BuiltinNote>No rule uses this cap yet.</BuiltinNote>
        )}
        <EndsLine windowEnd={cap.windowEnd} daysLeft={cap.daysLeft} />
        <FallbackNote fallback={cap.fallback} />
      </div>
    );
  }
  return (
    <div className={className} data-testid="cap-tracker-widget">
      {body}
    </div>
  );
}
