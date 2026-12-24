import React from 'react';

import { Card } from '@/components/ds/Card/Card';
import { Figures } from '@/components/ds/Figures/Figures';
import { Hero } from '@/components/ds/Hero/Hero';
import { Skeleton } from '@/components/ds/Skeleton/Skeleton';

function StatementBlockSkeleton() {
  return (
    <Card title={<Skeleton width={140} height={16} />} subtitle={<Skeleton width={110} height={12} />}>
      <div className="px-space-16 pb-space-14 flex flex-col gap-space-12">
        <Figures.Skeleton size="sm" count={3} />
        <Skeleton width={120} height={14} />
        <Skeleton height={14} />
        <Skeleton height={14} />
      </div>
    </Card>
  );
}

/** The summary and the statement blocks keep their places while the statements load. */
export function StatementsSkeleton() {
  return (
    <>
      <Hero.Skeleton label figures={3} />
      <Figures.Skeleton columns={4} count={4} />
      <div className="grid grid-cols-1 desk:grid-cols-2 gap-space-8 desk:gap-space-16">
        <StatementBlockSkeleton />
        <StatementBlockSkeleton />
      </div>
    </>
  );
}

/** The page while it loads (the route's `loading.tsx`). */
export function StatementsPageSkeleton() {
  return (
    <div className="flex flex-col gap-space-8 desk:gap-space-16">
      <StatementsSkeleton />
    </div>
  );
}
