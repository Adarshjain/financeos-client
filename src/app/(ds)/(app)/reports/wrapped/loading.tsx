import React from 'react';

import { WrappedSkeleton } from '@/features/reports/wrapped/WrappedSkeleton';

/** Shown inside the Reports shell while the year loads. */
export default function DsWrappedLoading() {
  return <WrappedSkeleton />;
}
