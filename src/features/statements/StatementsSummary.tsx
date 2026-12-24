import React from 'react';

import { Banner } from '@/components/ds/Banner/Banner';
import { type Figure, Figures } from '@/components/ds/Figures/Figures';
import { Hero } from '@/components/ds/Hero/Hero';
import { ProgressBar } from '@/components/ds/ProgressBar/ProgressBar';
import { StatusWords } from '@/components/ds/StatusWords/StatusWords';
import { Text } from '@/components/ds/Text/Text';
import { formatDate, formatMoney, formatPercent } from '@/lib/format';

import { nextDueCaption, type StatementsSummary as Summary } from './statementsModel';

/** The headline over every card's latest statement: what is still to pay, the figures beside it and the totals under it. */
export function StatementsSummary({ summary }: { summary: Summary }) {
  const { nextDue, utilisation, dueUnknownCount } = summary;
  const figures: Figure[] = [
    ...(nextDue
      ? [{ label: 'Next due', value: formatDate(nextDue.date, 'full'), caption: nextDueCaption(nextDue) }]
      : []),
    ...(summary.spentOnStatements != null
      ? [{ label: 'Spent on these statements', value: formatMoney(summary.spentOnStatements) }]
      : []),
    ...(summary.spentSince != null ? [{ label: 'Spent since', value: formatMoney(summary.spentSince) }] : []),
    ...(summary.interestAndFees != null
      ? [{ label: 'Interest and fees', value: formatMoney(summary.interestAndFees) }]
      : []),
  ];

  return (
    <div className="flex flex-col gap-space-8 desk:gap-space-12">
      <Text variant="label" tone="ink-3" as="div">
        Across the latest statement of each card
      </Text>
      <Hero
        data-testid="statements-hero"
        label="Still to pay"
        value={formatMoney(summary.stillToPay)}
        figures={[
          { label: 'Billed', value: formatMoney(summary.billed) },
          { label: 'Paid', value: formatMoney(summary.paid) },
          { label: 'Minimum due', value: formatMoney(summary.minimumDue) },
        ]}
      >
        {summary.overdueCount > 0 ? (
          <StatusWords items={[{ tone: 'danger', label: `${summary.overdueCount} overdue` }]} />
        ) : null}
        {utilisation ? (
          <ProgressBar
            value={utilisation.pct}
            label={`Utilisation ${formatPercent(utilisation.pct, { decimals: 0 })} of ${formatMoney(utilisation.limit)}`}
          />
        ) : null}
      </Hero>
      <Figures columns={4} figures={figures} />
      {dueUnknownCount > 0 ? (
        <Banner tone="warning">
          {dueUnknownCount === 1
            ? '1 statement has no due date or amount yet, so Still to pay and Minimum due leave it out.'
            : `${dueUnknownCount} statements have no due date or amount yet, so Still to pay and Minimum due leave them out.`}
        </Banner>
      ) : null}
    </div>
  );
}
