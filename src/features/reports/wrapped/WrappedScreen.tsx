'use client';

import React from 'react';

import { Card } from '@/components/ds/Card/Card';
import { Conceal } from '@/components/ds/Conceal/Conceal';
import { Figures } from '@/components/ds/Figures/Figures';
import { FilterChip } from '@/components/ds/FilterChip/FilterChip';
import { Hero } from '@/components/ds/Hero/Hero';
import { Select } from '@/components/ds/Select/Select';
import { ReportsTabs } from '@/features/reports/list/ReportsTabs';
import { formatCount, formatMoney } from '@/lib/format';
import { useAppRouter } from '@/lib/useAppRouter';

import type { WrappedResponse } from './wrapped.types';
import { WrappedCards } from './WrappedCards';
import { isEmptyYear, wrappedUrl, yearOptions } from './wrappedModel';
import { WrappedBodySkeleton } from './WrappedSkeleton';

/** The Wrapped tab: one calendar year of transactions, chosen in the address. */
export function WrappedScreen({ data }: { data: WrappedResponse }) {
  const router = useAppRouter();
  const [pending, startTransition] = React.useTransition();
  const [picked, setPicked] = React.useState(data.year);
  const year = pending ? picked : data.year;

  const choose = (value: string | string[]) => {
    const next = Number(value);
    setPicked(next);
    startTransition(() => router.replace(wrappedUrl(next), { scroll: false }));
  };

  return (
    <div className="flex flex-col gap-space-8 desk:gap-space-16">
      <ReportsTabs active="wrapped" />
      <div className="flex">
        <Select
          value={String(year)}
          options={yearOptions(data.years, year)}
          onValueChange={choose}
          trigger={
            <FilterChip hasDropdown className="shrink-0">
              {year}
            </FilterChip>
          }
        />
      </div>
      {pending ? <WrappedBodySkeleton /> : <WrappedBody data={data} />}
    </div>
  );
}

function WrappedBody({ data }: { data: WrappedResponse }) {
  const { spend, year } = data;
  const money = (value: number) => <Conceal>{formatMoney(value)}</Conceal>;
  return (
    <>
      <Hero label={`Spending in ${year}`} value={money(spend.total)}>
        <Figures
          figures={[
            { label: 'Payments', value: formatCount(spend.count) },
            { label: 'Median payment', value: money(spend.median) },
            { label: 'Average payment', value: money(spend.average) },
            { label: 'Refunds', value: money(spend.refunds) },
            { label: 'Net of refunds', value: money(spend.net) },
          ]}
        />
      </Hero>
      {isEmptyYear(data) ? (
        <Card>
          <Card.Empty>No transactions in {year}</Card.Empty>
        </Card>
      ) : (
        <WrappedCards data={data} />
      )}
    </>
  );
}
