import React from 'react';

import { WrappedShell } from '@/features/reports/wrapped/WrappedShell';

export default function DsWrappedLayout({ children }: { children: React.ReactNode }) {
  return <WrappedShell>{children}</WrappedShell>;
}
