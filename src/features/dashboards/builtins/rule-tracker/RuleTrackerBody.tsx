'use client';

// rule_tracker: one reward rule at a glance, over its current window: the spend it counted (opens those transactions), what
// it earned, how much of its cap is used (per cardholder when the cap is) and when the window ends.

import React from 'react';

import { Button } from '@/components/ds/Button/Button';
import { concealMoney } from '@/components/ds/Conceal/concealMoney';
import { ProgressBar } from '@/components/ds/ProgressBar/ProgressBar';
import { StatusWord } from '@/components/ds/StatusWords/StatusWords';
import { Text } from '@/components/ds/Text/Text';
import { BuiltinNote } from '@/features/dashboards/builtins/BuiltinParts';
import { stringParam } from '@/features/dashboards/builtins/subtitlesModel';
import type { BuiltinBodyProps } from '@/features/dashboards/builtins/types';
import { LazyReportUnderlyingDialog } from '@/features/reports/underlying/LazyReportUnderlyingDialogs';
import { formatCount, formatMoney } from '@/lib/format';
import { useRuleTracker } from '@/lib/query/hooks/useRewardTrackers';
import type { RuleTracker, RuleTrackerCap } from '@/lib/rewardTrackers.types';

import { capPercent, hasTotal, nativeAmountText, ruleSpendRequest, unitAmountText, windowRangeText } from '../reward-trackers/trackerModel';
import { EndsLine, FallbackNote, statusNote, TrackerError } from '../reward-trackers/TrackerParts';
import { RuleTrackerSkeleton } from './RuleTrackerSkeleton';

function CapUsage({ cap, rule }: { cap: RuleTrackerCap; rule: RuleTracker }) {
  const ownWindow = cap.windowStart !== rule.windowStart || cap.windowEnd !== rule.windowEnd;
  const others = cap.sharedRuleCount - 1;
  return (
    <div className="flex flex-col gap-space-8" data-testid="rule-tracker-cap">
      {cap.usage.map((u, i) => (
        <div key={u.cardholderId ?? i} className="flex flex-col gap-space-4" data-testid="rule-tracker-usage">
          {hasTotal(cap.cap) ? <ProgressBar value={capPercent(u.used, cap.cap)} /> : null}
          <Text variant="caption" tone="ink-3" as="div">
            {concealMoney(
              [
                u.cardholderLabel,
                `${unitAmountText(u.used, cap.unit)} of ${unitAmountText(cap.cap, cap.unit)} cap`,
                ownWindow ? windowRangeText(cap.windowStart, cap.windowEnd) : null,
              ]
                .filter(Boolean)
                .join(' · '),
            )}
          </Text>
          {u.remaining <= 0 ? (
            <Text variant="caption" as="div">
              <StatusWord tone="warning">Cap reached</StatusWord>
            </Text>
          ) : u.spendToMax != null && u.spendToMax > 0 ? (
            <Text variant="caption" tone="ink-3" as="div">
              {concealMoney(`${formatMoney(u.spendToMax)} more spend reaches the cap`)}
            </Text>
          ) : null}
        </div>
      ))}
      {others > 0 ? (
        <Text variant="caption" tone="ink-3" as="div">
          {`Shared with ${formatCount(others, ['other rule', 'other rules'])}`}
        </Text>
      ) : null}
      <FallbackNote fallback={cap.fallback} />
    </div>
  );
}

export function RuleTrackerBody({ params, className }: BuiltinBodyProps) {
  const ruleId = stringParam(params, 'ruleId');
  const { data: rule, isLoading, error, refetch } = useRuleTracker(ruleId);
  const [open, setOpen] = React.useState(false);

  let body: React.ReactNode;
  if (isLoading && !rule) {
    body = <RuleTrackerSkeleton />;
  } else if (error && !rule) {
    body = <TrackerError error={error} onRetry={() => void refetch()} />;
  } else if (!rule || rule.status === 'GONE') {
    body = <BuiltinNote>{statusNote('rule', 'GONE')}</BuiltinNote>;
  } else if (rule.status === 'ENDED' || rule.status === 'NOT_STARTED') {
    body = (
      <div className="flex flex-col gap-space-2">
        <Text variant="body-strong" as="div">
          {rule.name}
        </Text>
        <BuiltinNote>{statusNote('rule', rule.status, rule.status === 'ENDED' ? rule.activeTo : rule.activeFrom)}</BuiltinNote>
      </div>
    );
  } else {
    body = (
      <div className="flex flex-col gap-space-6" data-testid="rule-tracker">
        <Text variant="body-strong" as="div">
          {rule.name}
        </Text>
        {rule.spend != null ? (
          <Text variant="figure" as="div">
            <Button variant="link" size="inherit" onClick={() => setOpen(true)}>
              {concealMoney(formatMoney(rule.spend))}
            </Button>
          </Text>
        ) : null}
        {rule.earned != null ? (
          <Text variant="caption" tone="ink-3" as="div" data-testid="rule-tracker-earned">
            {concealMoney(`Earned ${nativeAmountText(rule.earned, rule.unit, rule.earnedValueInr)}`)}
          </Text>
        ) : null}
        {rule.cap ? <CapUsage cap={rule.cap} rule={rule} /> : null}
        <EndsLine windowEnd={rule.windowEnd} daysLeft={rule.daysLeft} />
        <FallbackNote fallback={rule.fallback} />
      </div>
    );
  }
  return (
    <div className={className} data-testid="rule-tracker-widget">
      {body}
      {open && rule && rule.spend != null && rule.accountId && rule.windowStart && rule.windowEnd ? (
        <LazyReportUnderlyingDialog
          request={ruleSpendRequest(rule.accountId, rule.id, rule.windowStart, rule.windowEnd)}
          title={`${rule.name} · ${formatMoney(rule.spend)}`}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </div>
  );
}
