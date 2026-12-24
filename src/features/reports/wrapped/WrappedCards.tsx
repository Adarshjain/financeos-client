import React from 'react';

import { Card } from '@/components/ds/Card/Card';
import { Conceal } from '@/components/ds/Conceal/Conceal';
import { GRID_GAP } from '@/components/ds/gridGap';
import { ListRow } from '@/components/ds/ListRow/ListRow';
import { ProgressBar } from '@/components/ds/ProgressBar/ProgressBar';
import { Text } from '@/components/ds/Text/Text';
import { formatCount, formatDate, formatMoney } from '@/lib/format';
import { LazyChart as Chart } from '@/lib/lazy/LazyChart';

import type { WrappedCategory, WrappedResponse } from './wrapped.types';
import { MONTH_LABELS, monthAmounts, paymentTitle, shareOfTotal, WEEKDAY_LABELS, weekdayCounts } from './wrappedModel';

const PAYMENTS: [string, string] = ['payment', 'payments'];

/** A label with its count underneath and the amount at the end. */
function AmountRow({ title, subtitle, amount }: { title: string; subtitle: string; amount: string }) {
  return (
    <ListRow
      wrap
      title={title}
      subtitle={subtitle}
      trailing={
        <Text variant="body-strong" as="span">
          <Conceal>{amount}</Conceal>
        </Text>
      }
    />
  );
}

function CategoryRow({ category, total }: { category: WrappedCategory; total: number }) {
  return (
    <Card.Row className="flex-col items-stretch gap-space-6">
      <div className="flex justify-between gap-space-12">
        <Text variant="body-strong" as="span" className="min-w-0 break-words">
          {category.name}
        </Text>
        <Text variant="body-strong" as="span" className="shrink-0">
          <Conceal>{formatMoney(category.amount)}</Conceal>
        </Text>
      </div>
      <ProgressBar value={shareOfTotal(category.amount, total)} aria-label={category.name} />
      <Text variant="caption" tone="ink-3" as="div">
        {formatCount(category.count, PAYMENTS)}
      </Text>
    </Card.Row>
  );
}

/** Everything under the headline: the year's months, categories, biggest spends, habits and other money movement. */
export function WrappedCards({ data }: { data: WrappedResponse }) {
  const setAside = data.setAside.filter((c) => c.count > 0);
  const { cardBills, selfTransfers } = data;
  const alsoWentOut = setAside.length > 0 || cardBills.count > 0 || selfTransfers.count > 0;

  return (
    <>
      <Card title="Month by month">
        <div className="px-space-16 pb-space-14">
          <Chart
            money
            data={{ chartType: 'bar', categories: MONTH_LABELS, series: [{ name: 'Spending', data: monthAmounts(data.months) }] }}
          />
        </div>
      </Card>
      <div className={`grid grid-cols-1 desk:grid-cols-2 items-start ${GRID_GAP}`}>
        {data.categories.length > 0 ? (
          <Card title="Where it went">
            {data.categories.map((c) => (
              <CategoryRow key={c.key ?? c.name} category={c} total={data.spend.total} />
            ))}
          </Card>
        ) : null}
        {data.biggestPayments.length > 0 ? (
          <Card title="Biggest payments">
            {data.biggestPayments.map((p) => (
              <AmountRow
                key={p.transactionId}
                title={paymentTitle(p)}
                subtitle={[formatDate(p.date, 'list'), p.accountName, p.categoryName].filter(Boolean).join(' · ')}
                amount={formatMoney(p.amount, { decimals: 'auto' })}
              />
            ))}
          </Card>
        ) : null}
        {data.biggestDays.length > 0 ? (
          <Card title="Biggest days">
            {data.biggestDays.map((d) => (
              <AmountRow
                key={d.date}
                title={formatDate(d.date, 'list')}
                subtitle={formatCount(d.count, PAYMENTS)}
                amount={formatMoney(d.amount)}
              />
            ))}
          </Card>
        ) : null}
        <Card title="By weekday">
          <div className="px-space-16 pb-space-14">
            <Chart
              money={false}
              data={{ chartType: 'bar', categories: WEEKDAY_LABELS, series: [{ name: 'Payments', data: weekdayCounts(data.weekdays) }] }}
            />
          </div>
        </Card>
        {data.accounts.length > 0 ? (
          <Card title="Accounts and cards">
            {data.accounts.map((a) => (
              <AmountRow key={a.accountId} title={a.name} subtitle={formatCount(a.count, PAYMENTS)} amount={formatMoney(a.amount)} />
            ))}
          </Card>
        ) : null}
        {alsoWentOut ? (
          <Card title="Also went out">
            {setAside.map((c) => (
              <AmountRow key={c.key ?? c.name} title={c.name} subtitle={formatCount(c.count, PAYMENTS)} amount={formatMoney(c.amount)} />
            ))}
            {cardBills.count > 0 ? (
              <AmountRow title="Card bills paid" subtitle={formatCount(cardBills.count, PAYMENTS)} amount={formatMoney(cardBills.amount)} />
            ) : null}
            {selfTransfers.count > 0 ? (
              <AmountRow
                title="Moved between your accounts"
                subtitle={formatCount(selfTransfers.count, ['transfer', 'transfers'])}
                amount={formatMoney(selfTransfers.amount)}
              />
            ) : null}
          </Card>
        ) : null}
        {data.moneyIn.length > 0 ? (
          <Card title="Money in">
            <Text variant="figure" as="div" className="px-space-16 pb-space-10">
              <Conceal>{formatMoney(data.moneyInTotal)}</Conceal>
            </Text>
            {data.moneyIn.map((c) => (
              <AmountRow key={c.key ?? c.name} title={c.name} subtitle={formatCount(c.count, ['credit', 'credits'])} amount={formatMoney(c.amount)} />
            ))}
          </Card>
        ) : null}
      </div>
    </>
  );
}
