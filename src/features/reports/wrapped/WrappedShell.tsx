'use client';

import React from 'react';

import { areaCrumb } from '@/features/shell/navigation';
import { ShellPage } from '@/features/shell/ShellPage';

/** The frame of Wrapped: the Reports top bar without the Reports list's add button. */
export function WrappedShell({ children }: { children: React.ReactNode }) {
  return (
    <ShellPage crumb={areaCrumb('reports')} title="Reports" flushTop>
      {children}
    </ShellPage>
  );
}
