import Link from 'next/link';
import React from 'react';

import { Button } from '@/components/ds/Button/Button';
import { Card } from '@/components/ds/Card/Card';
import { type Figure, Figures } from '@/components/ds/Figures/Figures';
import { Icon } from '@/components/ds/Icon/Icon';
import { ListRow } from '@/components/ds/ListRow/ListRow';
import { Menu } from '@/components/ds/Menu/Menu';
import { StatusWords } from '@/components/ds/StatusWords/StatusWords';
import { Text } from '@/components/ds/Text/Text';
import { appHref } from '@/features/shell/routes';
import type { BillSpendTransactionResponse, CardBillResponse } from '@/lib/api/types';
import { formatDate, formatMoney } from '@/lib/format';

import { canMarkPaid, maskedLast4, statusLine } from './statementsModel';

const money = (v: number) => formatMoney(v, { decimals: 'exact' });

export interface StatementBlockProps {
  bill: CardBillResponse;
  /** The statement's top transactions, amount first; empty when there are none or the spend is not loaded. */
  transactions: BillSpendTransactionResponse[];
  onMarkPaid: (bill: CardBillResponse) => void;
  onEditDetails: (bill: CardBillResponse) => void;
}

/** One card's current statement: its name and status line, what is due, what came in, what is left, and its biggest transactions. */
export function StatementBlock({ bill, transactions, onMarkPaid, onEditDetails }: StatementBlockProps) {
  const markable = canMarkPaid(bill);
  const editable = Boolean(bill.statementId);

  const figures: Figure[] = [
    { label: 'Total due', value: bill.totalAmountDue },
    { label: 'Credits received', value: bill.paidAmount },
    { label: 'Remaining', value: bill.remainingAmount },
  ]
    .filter((f) => f.value != null)
    .map((f) => ({ label: f.label, value: money(f.value as number) }));

  return (
    <Card data-testid="statement-block" data-statement-id={bill.statementId ?? undefined}>
      <Card.Header>
        <div className="min-w-0 flex flex-col gap-space-4">
          <div className="flex flex-wrap items-baseline gap-x-space-6">
            <Card.Title truncate={false}>{bill.accountName}</Card.Title>
            {bill.last4 ? (
              <Text variant="label" tone="ink-3" as="span">
                {maskedLast4(bill.last4)}
              </Text>
            ) : null}
          </div>
          <StatusWords items={statusLine(bill)} />
        </div>
        {markable || editable ? (
          <div className="shrink-0 flex items-center">
            <Menu
              align="end"
              trigger={
                <Button variant="secondary" size="sm" iconOnly aria-label="More actions">
                  <Icon name="more" size="sm" />
                </Button>
              }
            >
              {markable ? <Menu.Item onSelect={() => onMarkPaid(bill)}>Mark paid</Menu.Item> : null}
              {editable ? <Menu.Item onSelect={() => onEditDetails(bill)}>Edit details</Menu.Item> : null}
            </Menu>
          </div>
        ) : null}
      </Card.Header>
      <div className="px-space-16 pb-space-14 flex flex-col gap-space-12">
        <Figures size="sm" figures={figures} />
        {transactions.length > 0 ? (
          <Text variant="body-strong" as="h3">
            Top transactions
          </Text>
        ) : null}
      </div>
      {transactions.map((t) => (
        <ListRow
          key={t.transactionId}
          wrap
          title={t.description ?? t.categoryName ?? 'Transaction'}
          subtitle={t.categoryName ? `${formatDate(t.date, 'list')} · ${t.categoryName}` : formatDate(t.date, 'list')}
          trailing={
            <Text variant="body-strong" as="span">
              {money(t.amount)}
            </Text>
          }
        />
      ))}
      <Card.Footer>
        <Button variant="link" size="sm" asChild>
          <Link href={appHref(`/accounts/${bill.accountId}/statements`)}>View statements</Link>
        </Button>
      </Card.Footer>
    </Card>
  );
}
