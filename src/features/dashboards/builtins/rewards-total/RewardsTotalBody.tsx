'use client';

// rewards_total: what the rewards engine paid over a period (this month, last month, this / last financial year, the last
// 12 months), on every card or one: a rupee headline that opens the reward lines, and any points with no rupee value
// listed apart.

import React from 'react';

import { Button } from '@/components/ds/Button/Button';
import { concealMoney } from '@/components/ds/Conceal/concealMoney';
import { EmptyState } from '@/components/ds/EmptyState/EmptyState';
import { Text } from '@/components/ds/Text/Text';
import { BuiltinNote } from '@/features/dashboards/builtins/BuiltinParts';
import { stringParam } from '@/features/dashboards/builtins/subtitlesModel';
import type { BuiltinBodyProps } from '@/features/dashboards/builtins/types';
import { LazyReportUnderlyingDialog } from '@/features/reports/underlying/LazyReportUnderlyingDialogs';
import { formatCount, formatMoney } from '@/lib/format';
import { useRewardsTotalTracker } from '@/lib/query/hooks/useRewardTrackers';

import { totalRequest, unvaluedPointsOf } from '../reward-trackers/trackerModel';
import { TrackerError } from '../reward-trackers/TrackerParts';
import { RewardsTotalSkeleton } from './RewardsTotalSkeleton';

export const DEFAULT_REWARDS_PERIOD = 'current_fy';

export function RewardsTotalBody({ params, className }: BuiltinBodyProps) {
  const period = stringParam(params, 'period') ?? DEFAULT_REWARDS_PERIOD;
  const accountId = stringParam(params, 'accountId');
  const { data: total, isLoading, error, refetch } = useRewardsTotalTracker(period, accountId);
  const [open, setOpen] = React.useState(false);

  let body: React.ReactNode;
  if (isLoading && !total) {
    body = <RewardsTotalSkeleton />;
  } else if (error && !total) {
    body = <TrackerError error={error} onRetry={() => void refetch()} />;
  } else if (!total || total.status === 'GONE') {
    body = <BuiltinNote>This card is closed or no longer exists.</BuiltinNote>;
  } else {
    const unvalued = total.cards.map((card) => ({ card, points: unvaluedPointsOf(card) })).filter((u) => u.points > 0);
    const value = total.valueInr;
    body =
      value === 0 && unvalued.length === 0 ? (
        <EmptyState compact description="No rewards in this period" />
      ) : (
        <div className="flex flex-col gap-space-2" data-testid="rewards-total">
          {value != null ? (
            <Text variant="figure" as="div">
              <Button variant="link" size="inherit" onClick={() => setOpen(true)}>
                {concealMoney(formatMoney(value))}
              </Button>
            </Text>
          ) : null}
          {unvalued.map(({ card, points }) => (
            <Text key={card.accountId} variant="caption" tone="ink-3" as="p" data-testid="rewards-total-unvalued">
              {`+ ${formatCount(points)} points not valued${total.cards.length > 1 ? ` on ${card.accountName}` : ''}`}
            </Text>
          ))}
        </div>
      );
  }
  return (
    <div className={className} data-testid="rewards-total-widget">
      {body}
      {open && total?.from && total.to && total.valueInr != null ? (
        <LazyReportUnderlyingDialog
          request={totalRequest(total.from, total.to, accountId)}
          title={formatMoney(total.valueInr)}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </div>
  );
}
