'use client';

import React from 'react';

import { Banner } from '@/components/ds/Banner/Banner';
import { Card } from '@/components/ds/Card/Card';
import { EmptyState } from '@/components/ds/EmptyState/EmptyState';
import { EditDetailsDialog } from '@/features/accounts/detail/statements/EditDetailsDialog';
import { MarkPaidDialog } from '@/features/bills/MarkPaidDialog';
import type { CardBillResponse } from '@/lib/api/types';
import { useBillSpendSummary, useStatementBills } from '@/lib/query/hooks/useBills';

import { StatementBlock } from './StatementBlock';
import {
  buildSummary,
  detailsInitial,
  hasSpend,
  sortBills,
  spendStatementIds,
  statementLabel,
  topTransactions,
  withStatement,
} from './statementsModel';
import { StatementsSkeleton } from './StatementsSkeleton';
import { StatementsSpend } from './StatementsSpend';
import { StatementsSummary } from './StatementsSummary';

/**
 * The current statement of every open card with one (and closed cards that still owe), under a summary of them all.
 * Mark paid and Edit details open their dialogs from state; both refresh the bills and the spend through the bill queries.
 */
export function StatementsScreen() {
  const { data, error, isFetching, isPending, refetch } = useStatementBills();
  const bills = React.useMemo(() => withStatement(data ?? []), [data]);
  const ids = React.useMemo(() => spendStatementIds(bills), [bills]);
  const { data: spend } = useBillSpendSummary(ids);
  const [paying, setPaying] = React.useState<{ bill: CardBillResponse; open: boolean } | null>(null);
  const [editing, setEditing] = React.useState<{ bill: CardBillResponse; open: boolean } | null>(null);

  const sorted = React.useMemo(() => sortBills(bills), [bills]);
  const summary = React.useMemo(() => buildSummary(bills), [bills]);

  const failed = Boolean(error) && !data;
  const retry = { label: 'Retry', loading: isFetching, onSelect: () => void refetch() };

  let body: React.ReactNode;
  if (isPending && !failed) {
    body = <StatementsSkeleton />;
  } else if (failed) {
    body = (
      <Banner tone="danger" action={retry}>
        Couldn&apos;t load statements.
      </Banner>
    );
  } else if (bills.length === 0) {
    body = (
      <Card>
        <EmptyState
          title="No card statements yet"
          description="Statements appear here once a credit card statement is imported."
        />
      </Card>
    );
  } else {
    body = (
      <>
        {error ? (
          <Banner tone="danger" action={retry}>
            Couldn&apos;t refresh statements.
          </Banner>
        ) : null}
        <StatementsSummary summary={summary} />
        <div className="grid grid-cols-1 desk:grid-cols-2 gap-space-8 desk:gap-space-16 items-start">
          {sorted.map((bill) => (
            <StatementBlock
              key={bill.statementId ?? bill.accountId}
              bill={bill}
              transactions={topTransactions(spend, bill.statementId)}
              onMarkPaid={(b) => setPaying({ bill: b, open: true })}
              onEditDetails={(b) => setEditing({ bill: b, open: true })}
            />
          ))}
        </div>
        {hasSpend(spend) ? <StatementsSpend spend={spend} /> : null}
      </>
    );
  }

  return (
    <div className="flex flex-col gap-space-8 desk:gap-space-16">
      {body}
      {paying?.bill.statementId ? (
        <MarkPaidDialog
          open={paying.open}
          onOpenChange={(open) => setPaying((p) => (p ? { ...p, open } : p))}
          statementId={paying.bill.statementId}
          cardName={paying.bill.accountName}
          remaining={paying.bill.remainingAmount ?? null}
        />
      ) : null}
      {editing?.bill.statementId ? (
        <EditDetailsDialog
          open={editing.open}
          onOpenChange={(open) => setEditing((e) => (e ? { ...e, open } : e))}
          statementId={editing.bill.statementId}
          statementLabel={statementLabel(editing.bill)}
          initial={detailsInitial(editing.bill)}
        />
      ) : null}
    </div>
  );
}
