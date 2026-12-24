import React from 'react';

import { Card } from '@/components/ds/Card/Card';
import { ListRow } from '@/components/ds/ListRow/ListRow';
import { Text } from '@/components/ds/Text/Text';
import { ChartBreakdown } from '@/components/organisms/Chart/ChartBreakdown';
import type { BillSpendSummaryResponse } from '@/lib/api/types';
import { formatDate, formatMoney } from '@/lib/format';

import { spendChartData } from './statementsModel';

/** Spend by category across the listed statements, beside the largest single debits. */
export function StatementsSpend({ spend }: { spend: BillSpendSummaryResponse }) {
  const data = React.useMemo(() => spendChartData(spend), [spend]);
  return (
    <section className="flex flex-col gap-space-8" data-testid="statements-spend">
      <div className="flex flex-col gap-space-2">
        <Text variant="heading" as="h2">
          Spend by category
        </Text>
        <Text variant="label" tone="ink-3" as="div">
          Debits on these statements, leaving out transfers, card payments and excluded transactions.
        </Text>
      </div>
      <div className="grid grid-cols-1 desk:grid-cols-2 gap-space-8 desk:gap-space-16 items-start">
        <Card>
          <ChartBreakdown data={data} money rowsLabel="Category" wrapLabels />
        </Card>
        {spend.largest.length > 0 ? (
          <Card title="Largest transactions">
            {spend.largest.map((t) => (
              <ListRow
                key={t.transactionId}
                wrap
                title={t.description ?? t.categoryName ?? 'Transaction'}
                subtitle={`${t.accountName} · ${formatDate(t.date, 'list')}`}
                trailing={
                  <Text variant="body-strong" as="span">
                    {formatMoney(t.amount, { decimals: 'exact' })}
                  </Text>
                }
              />
            ))}
          </Card>
        ) : null}
      </div>
    </section>
  );
}
