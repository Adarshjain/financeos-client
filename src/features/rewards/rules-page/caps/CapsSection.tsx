'use client';

import React from 'react';

import { Button } from '@/components/ds/Button/Button';
import { Card } from '@/components/ds/Card/Card';
import { ConfirmDialog } from '@/components/ds/Dialog/Dialog';
import { ListRow } from '@/components/ds/ListRow/ListRow';
import { ProgressBar } from '@/components/ds/ProgressBar/ProgressBar';
import { Text } from '@/components/ds/Text/Text';
import { showToast } from '@/components/ds/Toast/Toast';
import { useDeleteRewardCapBucket, useRewardCapBuckets } from '@/features/rewards/queries/useRewardCapBucketsQueries';
import { useRewardRules } from '@/features/rewards/queries/useRewardRulesQueries';
import { dsRewardNotifier } from '@/features/rewards/rewardNotifier';
import { formatCount } from '@/lib/format';
import type { RewardCapBucket } from '@/lib/rewards.types';

import { AddRewardToDashboard, type RewardDashboardTarget } from '../AddRewardToDashboard';
import { isRowPress } from '../rowPress';
import type { CapUsage } from '../rulesPageModel';
import { useRefreshUsage } from '../rulesRefresh';
import { CapDialog } from './CapDialog';
import { capSubtitle } from './capModel';

type Open = { mode: 'new' } | { mode: 'edit'; id: string } | null;

/** The Caps card of the Earning rules page: shared ceilings that rules draw from. */
export function CapsSection({ accountId, usage }: { accountId: string; usage?: Record<string, CapUsage> }) {
  const caps = useRewardCapBuckets(accountId).data ?? [];
  const rules = useRewardRules(accountId).data ?? [];
  const remove = useDeleteRewardCapBucket();
  const refresh = useRefreshUsage();
  const [open, setOpen] = React.useState<Open>(null);
  const [deleting, setDeleting] = React.useState<RewardCapBucket | null>(null);
  const [dashboardTarget, setDashboardTarget] = React.useState<RewardDashboardTarget | null>(null);

  const editing = open?.mode === 'edit' ? caps.find((c) => c.id === open.id) : undefined;
  const usedByRules = (cap: RewardCapBucket) =>
    cap.ruleCount > 0 || rules.some((rule) => rule.capBucketId === cap.id);

  const confirmDelete = () => {
    if (!deleting) return;
    remove.mutate(deleting.id, {
      onSuccess: () => {
        showToast('Cap deleted');
        refresh();
        setDeleting(null);
        setOpen(null);
      },
      onError: (e) => dsRewardNotifier.failure(e, "Couldn't delete the cap. Try again."),
    });
  };

  return (
    <Card
      title="Caps"
      subtitle="Shared buckets rules can draw from"
      action={
        <Text variant="label" as="div">
          <Button variant="link" size="sm" disabled={!accountId} onClick={() => setOpen({ mode: 'new' })}>
            Add cap
          </Button>
        </Text>
      }
    >
      {caps.length === 0 ? (
        <Card.Empty>
          No shared caps. Use one when several rules must share a single ceiling, then pick it in each rule’s limits.
        </Card.Empty>
      ) : (
        caps.map((cap) => (
          <ListRow
            key={cap.id}
            clickable
            title={cap.name}
            actions={[{ id: 'add-to-dashboard', label: 'Add to dashboard', onSelect: () => setDashboardTarget({ kind: 'cap', id: cap.id, name: cap.name }) }]}
            subtitle={capSubtitle(cap, rules)}
            onClick={(e) => {
              // A click or key press from the row's menu or its More options trigger bubbles here; it is not a row press.
              if (isRowPress(e)) setOpen({ mode: 'edit', id: cap.id });
            }}
            trailing={
              usage?.[cap.id] ? (
                <div className="flex w-space-96 max-w-full flex-col items-end gap-space-4 desk:w-container-xs">
                  <ProgressBar className="w-full" value={usage[cap.id].pct} tone={usage[cap.id].tone} />
                  <Text variant="caption" tone="ink-3">
                    {usage[cap.id].label}
                  </Text>
                </div>
              ) : undefined
            }
          />
        ))
      )}

      {open?.mode === 'new' || editing ? (
        <CapDialog
          key={editing?.id ?? 'new'}
          accountId={accountId}
          cap={editing}
          usedByRules={editing ? usedByRules(editing) : false}
          onClose={() => setOpen(null)}
          onDelete={editing ? () => setDeleting(editing) : undefined}
        />
      ) : null}

      {dashboardTarget ? <AddRewardToDashboard target={dashboardTarget} onClose={() => setDashboardTarget(null)} /> : null}

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => (o ? undefined : setDeleting(null))}
        title={`Delete cap "${deleting?.name ?? ''}"?`}
        description={
          deleting && usedByRules(deleting)
            ? `${deleting.ruleCount ? formatCount(deleting.ruleCount, ['rule', 'rules']) : 'Some rules'} still use this cap. Detach them first; the rules stay.`
            : "The cap goes. Your rules and rewards stay. This can't be undone."
        }
        confirmLabel="Delete"
        confirmDisabled={deleting ? usedByRules(deleting) : false}
        loading={remove.isPending}
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
      />
    </Card>
  );
}
