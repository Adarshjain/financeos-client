import React from 'react';

import { Skeleton } from '@/components/ds/Skeleton/Skeleton';

/** The cap name, the usage figure and the bar. */
export function CapTrackerSkeleton() {
  return (
    <div className="flex flex-col gap-space-6" data-testid="widget-skeleton">
      <Skeleton width="50%" height={14} />
      <Skeleton width="60%" height={22} />
      <Skeleton width="40%" height={12} />
      <Skeleton height={6} />
    </div>
  );
}
