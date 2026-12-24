import React from 'react';

import { Card } from '@/components/ds/Card/Card';
import { Figures } from '@/components/ds/Figures/Figures';
import { Hero } from '@/components/ds/Hero/Hero';
import { Skeleton } from '@/components/ds/Skeleton/Skeleton';
import { ReportsTabs } from '@/features/reports/list/ReportsTabs';

/** The headline and the first card while a year loads. */
export function WrappedBodySkeleton() {
  return (
    <div className="flex flex-col gap-space-8 desk:gap-space-16" data-testid="wrapped-loading">
      {/* The loaded hero draws five figures as its children, with its own gaps. */}
      <div className="flex flex-col gap-space-8 desk:gap-space-12">
        <Hero.Skeleton label />
        <Figures.Skeleton count={5} />
      </div>
      <Card>
        <div className="p-space-16">
          <Skeleton className="h-auto aspect-video desk:aspect-wide w-full" />
        </div>
      </Card>
    </div>
  );
}

/** The whole page's loading state: tabs, the year chip, then the body. */
export function WrappedSkeleton() {
  return (
    <div className="flex flex-col gap-space-8 desk:gap-space-16">
      <ReportsTabs active="wrapped" />
      <Skeleton height={28} width={72} />
      <WrappedBodySkeleton />
    </div>
  );
}
