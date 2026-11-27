'use client';

import React from 'react';

import { Card } from '@/components/ds/Card/Card';
import { EmptyState } from '@/components/ds/EmptyState/EmptyState';

/** The account has no statements at all: the live empty copy, and the way to add one. */
export function StatementsEmpty({ accountId, fileOnly = false }: { accountId: string; fileOnly?: boolean }) {
  return (
    <Card>
      <EmptyState
        title="No statements yet"
        description={
          fileOnly
            ? 'Each Excel or CSV file you import for this account is listed here.'
            : 'Statements accumulate automatically when ingested via file upload or Gmail automatic sync. Upload your statements in settings or verify your sync rules.'
        }
        action={{
          label: 'Upload statement',
          href: `/transactions/import?account=${accountId}`,
        }}
      />
    </Card>
  );
}
