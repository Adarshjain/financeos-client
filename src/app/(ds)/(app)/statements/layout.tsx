import React from 'react';

import { StatementsShell } from '@/features/statements/StatementsShell';

export default function DsStatementsLayout({ children }: { children: React.ReactNode }) {
  return <StatementsShell>{children}</StatementsShell>;
}
