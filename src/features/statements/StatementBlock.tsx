'use client';

import Link from 'next/link';
import React from 'react';

import { Banner } from '@/components/ds/Banner/Banner';
import { Button } from '@/components/ds/Button/Button';
import { Card } from '@/components/ds/Card/Card';
import { DateTile } from '@/components/ds/DateTile/DateTile';
import { type Figure, Figures } from '@/components/ds/Figures/Figures';
import { Icon } from '@/components/ds/Icon/Icon';
import { Menu } from '@/components/ds/Menu/Menu';
import { ProgressBar } from '@/components/ds/ProgressBar/ProgressBar';
import { StatusWords } from '@/components/ds/StatusWords/StatusWords';
import { Text } from '@/components/ds/Text/Text';
import { missingBanner } from '@/features/accounts/detail/statements/detailModel';
import { billPaidDate } from '@/features/bills/billsModel';
import { appHref } from '@/features/shell/routes';
import type { CardBillResponse } from '@/lib/api/types';
import { formatCount, formatDate, formatMoney, formatPercent } from '@/lib/format';

import {
  canMarkPaid,
  dateTileParts,
  dueLine,
  maskedLast4,
  purchasesChange,
  purchasesChangeText,
  statusWord,
} from './statementsModel';

const money = (v: number) => formatMoney(v, { decimals: 'exact' });

/** The figures that are present, as Figures wants them. */
const present = (items: { label: string; value: number | null | undefined; caption?: string }[]): Figure[] =>
  items.filter((i) => i.value != null).map((i) => ({ label: i.label, value: money(i.value as number), caption: i.caption }));

export interface StatementBlockProps {
  bill: CardBillResponse;
  onMarkPaid: (bill: CardBillResponse) => void;
  onEditDetails: (bill: CardBillResponse) => void;
}

/** One card's current statement: header with its status and menu, the due block, the statement's figures and what has happened since. */
export function StatementBlock({ bill, onMarkPaid, onEditDetails }: StatementBlockProps) {
  const awaiting = bill.status === 'AWAITING_STATEMENT';
  const digest = bill.digest;
  const word = statusWord(bill.status);
  const markable = canMarkPaid(bill);
  const editable = !awaiting && Boolean(bill.statementId);
  const missing = editable && bill.missingDetails.length > 0 ? missingBanner(bill.missingDetails) : null;

  const change = purchasesChange(digest);
  const statementFigures: Figure[] = digest
    ? [
        ...(digest.totalPurchases != null
          ? [
              {
                label: 'Purchases',
                value: money(digest.totalPurchases),
                caption: change ? purchasesChangeText(change) : undefined,
              },
            ]
          : []),
        ...present([
          { label: 'Payments received', value: digest.paymentsReceived },
          { label: 'Interest', value: digest.financeCharges },
          { label: 'Fees', value: digest.feesAndCharges },
          { label: 'Previous balance', value: digest.previousBalance },
                  ]),
        ...(digest.availableCreditLimit != null
          ? [{ label: 'Available limit', value: formatMoney(digest.availableCreditLimit) }]
          : []),
        ...(digest.transactionCount != null ? [{ label: 'Transactions', value: formatCount(digest.transactionCount) }] : []),
      ]
    : [];

  const dueFigures = awaiting
    ? []
    : present([
        { label: 'Total due', value: bill.totalAmountDue },
        { label: 'Minimum due', value: bill.minimumAmountDue },
        { label: 'Paid', value: bill.paidAmount },
        { label: 'Remaining', value: bill.remainingAmount },
      ]);
  const line = awaiting ? null : dueLine(bill, billPaidDate(bill));

  const rewardFigures: Figure[] = digest
    ? [
        ...(digest.rewardPointsEarned != null ? [{ label: 'Points earned', value: formatCount(digest.rewardPointsEarned) }] : []),
        ...(digest.rewardPointsBalance != null ? [{ label: 'Points balance', value: formatCount(digest.rewardPointsBalance) }] : []),
      ]
    : [];

  const pct = digest?.utilizationPct;
  const limit = digest?.creditLimit;

  const statusItems = [
    { tone: word.tone, label: word.label },
    ...(bill.accountClosedOn ? [{ tone: 'neutral' as const, label: 'Closed' }] : []),
  ];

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
          <StatusWords items={statusItems} />
          {bill.periodStart && bill.periodEnd ? (
            <Text variant="label" tone="ink-3" as="div">
              {`Period ${formatDate(bill.periodStart, 'full')} to ${formatDate(bill.periodEnd, 'full')}`}
            </Text>
          ) : null}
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
        {bill.paymentDueDate || dueFigures.length > 0 || line ? (
          <div className="flex items-start gap-space-12">
            {bill.paymentDueDate ? <DateTile className="w-8" {...dateTileParts(bill.paymentDueDate)} /> : null}
            <div className="min-w-0 grow flex flex-col gap-space-8">
              <Figures size="sm" figures={dueFigures} />
              {line ? (
                <Text variant="label" tone={bill.status === 'OVERDUE' ? 'danger' : 'ink-2'} as="div">
                  {line}
                </Text>
              ) : null}
            </div>
          </div>
        ) : null}
        <Figures size="sm" figures={statementFigures} />
        {pct != null && limit != null ? (
          <ProgressBar value={pct} label={`${formatPercent(pct, { decimals: 0 })} of ${formatMoney(limit)} used`} />
        ) : null}
        <Figures size="sm" figures={rewardFigures} />
        {bill.unbilledAmount != null ? (
          <Figures size="sm" figures={[{ label: 'Spent since statement', value: money(bill.unbilledAmount) }]} />
        ) : null}
        {bill.nextStatementExpectedOn ? (
          <Text variant="label" tone="ink-3" as="div">
            {`Next statement expected ${formatDate(bill.nextStatementExpectedOn, 'full')}`}
          </Text>
        ) : null}
        {missing ? (
          <Banner tone="warning" action={{ label: 'Fill in', onSelect: () => onEditDetails(bill) }}>
            {missing}
          </Banner>
        ) : null}
      </div>
      <Card.Footer>
        <Button variant="link" size="sm" asChild>
          <Link href={appHref(`/accounts/${bill.accountId}/statements`)}>View statements</Link>
        </Button>
      </Card.Footer>
    </Card>
  );
}
