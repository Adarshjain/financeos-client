'use client';

import React from 'react';

import { Dialog } from '@/components/ds/Dialog/Dialog';
import { Select } from '@/components/ds/Select/Select';
import { ErrorState } from '@/components/organisms/ErrorState/ErrorState';
import type { DashboardResponse } from '@/lib/dashboards.types';
import { useDashboards } from '@/lib/query/hooks/useDashboards';

export interface AddToDashboardDialogProps {
  /** What is being added, as the dialog names it ("Spend by category"). */
  name: string;
  /** Whether a dashboard already has it: that dashboard is disabled. */
  alreadyOn: (dashboard: DashboardResponse) => boolean;
  adding: boolean;
  onAdd: (dashboardId: string) => void;
  onClose: () => void;
}

/** Picks one of the user's dashboards to put `name` on, as a new widget below the others. */
export function AddToDashboardDialog({ name, alreadyOn, adding, onAdd, onClose }: AddToDashboardDialogProps) {
  const dashboards = useDashboards();
  const [chosen, setChosen] = React.useState('');
  return (
    <Dialog open onOpenChange={(open) => (open || adding ? undefined : onClose())}>
      <Dialog.Content
        size="sm"
        title="Add to dashboard"
        description={`${name} becomes a widget at the bottom of the dashboard.`}
        secondary={{ label: 'Cancel', onSelect: onClose, disabled: adding }}
        primary={{
          label: 'Add to dashboard',
          loading: adding,
          disabled: adding || !chosen || dashboards.isError,
          onSelect: () => onAdd(chosen),
        }}
      >
        <Dialog.Body>
          {dashboards.isError ? (
            <ErrorState
              title="Couldn't load dashboards"
              action={{ label: 'Retry', onSelect: () => void dashboards.refetch() }}
            />
          ) : (
            <Select
              label="Dashboard"
              placeholder="Choose a dashboard"
              loading={dashboards.isLoading}
              options={(dashboards.data ?? []).map((d) => ({
                value: d.id,
                label: d.name,
                disabled: alreadyOn(d),
                disabledReason: 'Already on this dashboard',
              }))}
              value={chosen}
              onValueChange={(v) => setChosen(v as string)}
            />
          )}
        </Dialog.Body>
      </Dialog.Content>
    </Dialog>
  );
}
