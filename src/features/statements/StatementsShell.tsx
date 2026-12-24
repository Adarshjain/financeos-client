import React from 'react';

import { areaCrumb } from '@/features/shell/navigation';
import { ShellPage } from '@/features/shell/ShellPage';

/** The frame of `/statements`, applied by the route layout: top bar (titled Statements, under Money), then the page. */
export function StatementsShell({ children }: { children: React.ReactNode }) {
  return (
    <ShellPage crumb={areaCrumb('statements')} title="Statements">
      {children}
    </ShellPage>
  );
}
