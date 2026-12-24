import { dehydrate, HydrationBoundary } from '@tanstack/react-query';
import React from 'react';

import { signInIfPrefetchFailed } from '@/features/shell/loadHelpers';
import { spendStatementIds } from '@/features/statements/statementsModel';
import { StatementsScreen } from '@/features/statements/StatementsScreen';
import type { CardBillResponse } from '@/lib/api/types';
import { billsApi } from '@/lib/apiClient';
import { getQueryClient } from '@/lib/query/client';
import { keys } from '@/lib/query/keys';

export const metadata = {
  title: 'Statements',
  description: 'The current statement of every open card.',
};

export default async function DsStatementsPage() {
  const qc = getQueryClient();
  const billsKey = keys.bills.statementList();
  await qc.prefetchQuery({
    queryKey: billsKey,
    queryFn: () => billsApi.list(null, { includeClosedUnpaid: true }),
  });
  // The spend covers the statements just fetched; a failed prefetch leaves it out and the client retries.
  const ids = spendStatementIds(qc.getQueryData<CardBillResponse[]>(billsKey) ?? []);
  if (ids.length > 0) {
    await qc.prefetchQuery({
      queryKey: keys.bills.spendSummary(ids),
      queryFn: () => billsApi.spendSummary(ids),
    });
  }
  await signInIfPrefetchFailed(qc, billsKey);
  return (
    <HydrationBoundary state={dehydrate(qc)}>
      <StatementsScreen />
    </HydrationBoundary>
  );
}
