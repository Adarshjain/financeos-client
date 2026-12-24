'use client';

import Link from 'next/link';
import React from 'react';

import { type TabItem, Tabs } from '@/components/ds/Tabs/Tabs';

import { DASHBOARDS_HREF, REPORTS_HREF, WRAPPED_HREF } from './reportsListModel';

export interface ReportsTabsProps {
  /** Which tab is current; default Reports. */
  active?: 'dashboards' | 'reports' | 'wrapped';
}

/** The Dashboards · Reports · Wrapped tab strip, shared by the lists and Wrapped. */
export function ReportsTabs({ active = 'reports' }: ReportsTabsProps) {
  const items: TabItem[] = [
    { value: 'dashboards', label: 'Dashboards', asChild: true, children: <Link href={DASHBOARDS_HREF} /> },
    { value: 'reports', label: 'Reports', asChild: true, children: <Link href={REPORTS_HREF} /> },
    { value: 'wrapped', label: 'Wrapped', asChild: true, children: <Link href={WRAPPED_HREF} /> },
  ];
  return <Tabs items={items} value={active} />;
}
