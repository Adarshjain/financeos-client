'use client';

// "Add to dashboard" for one rule, milestone or cap of the Earning rules page: the shared dialog picks the dashboard, then
// the matching tracker built-in is added to it with the object's id (the server reads the dashboard fresh before the save).
// The toast's Undo takes the widget off again.

import { useMutation, useQueryClient } from '@tanstack/react-query';
import React from 'react';

import { showToast } from '@/components/ds/Toast/Toast';
import { addBuiltinToDashboard, removeWidgetFromDashboard } from '@/features/dashboards/dashboardActions';
import { AddToDashboardDialog } from '@/features/reports/list/AddToDashboardDialog';
import { unwrapAction } from '@/lib/actionResult';
import { getErrorMessage } from '@/lib/api/errorMessage';
import { widgetParams } from '@/lib/dashboards.helpers';
import type { DashboardResponse } from '@/lib/dashboards.types';
import { storeSavedDashboard } from '@/lib/query/hooks/useDashboards';
import { keys } from '@/lib/query/keys';

export type RewardObjectKind = 'rule' | 'milestone' | 'cap';

/** The tracker built-in for each kind, and the param that names the object. */
const TRACKERS: Record<RewardObjectKind, { builtinKey: string; param: string }> = {
  rule: { builtinKey: 'rule_tracker', param: 'ruleId' },
  milestone: { builtinKey: 'milestone_tracker', param: 'milestoneId' },
  cap: { builtinKey: 'cap_tracker', param: 'capBucketId' },
};

/** Whether the dashboard already carries the tracker for this object (needs the dashboard's widgets). */
export function hasTracker(dashboard: DashboardResponse, kind: RewardObjectKind, id: string): boolean {
  const { builtinKey, param } = TRACKERS[kind];
  return (dashboard.widgets ?? []).some((w) => w.builtinKey === builtinKey && widgetParams(w)[param] === id);
}

export interface RewardDashboardTarget {
  kind: RewardObjectKind;
  id: string;
  name: string;
}

export function AddRewardToDashboard({ target, onClose }: { target: RewardDashboardTarget; onClose: () => void }) {
  const queryClient = useQueryClient();
  const failed = (fallback: string) => (e: unknown) => showToast(getErrorMessage(e, fallback), { tone: 'danger' });
  const removeWidget = useMutation({
    mutationFn: ({ dashboardId, widgetId }: { dashboardId: string; widgetId: string }) =>
      unwrapAction(removeWidgetFromDashboard(dashboardId, widgetId)),
    onSuccess: (saved) => {
      if (saved) storeSavedDashboard(queryClient, saved);
      showToast(saved ? `Removed from ${saved.name}` : 'Already removed');
      void queryClient.invalidateQueries({ queryKey: keys.dashboards.all });
    },
    onError: failed("Couldn't remove the widget from the dashboard. Try again."),
  });
  const add = useMutation({
    mutationFn: (dashboardId: string) => {
      const { builtinKey, param } = TRACKERS[target.kind];
      return unwrapAction(addBuiltinToDashboard(dashboardId, builtinKey, { [param]: target.id }));
    },
    onSuccess: ({ saved, widgetId }) => {
      storeSavedDashboard(queryClient, saved);
      showToast(`Added to ${saved.name}`, {
        action: { label: 'Undo', onSelect: () => removeWidget.mutate({ dashboardId: saved.id, widgetId }) },
      });
      void queryClient.invalidateQueries({ queryKey: keys.dashboards.all });
    },
    onError: failed("Couldn't add the widget to the dashboard. Try again."),
  });

  return (
    <AddToDashboardDialog
      name={target.name}
      alreadyOn={(d) => hasTracker(d, target.kind, target.id)}
      adding={add.isPending}
      onAdd={(dashboardId) => add.mutate(dashboardId, { onSuccess: onClose })}
      onClose={onClose}
    />
  );
}
