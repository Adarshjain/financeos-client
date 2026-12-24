import React from 'react';

import { readRecentCollapsed } from '@/features/chat/recentCollapsedCookie';
import { RecentCollapsedProvider } from '@/features/chat/RecentCollapsedProvider';

/** Reads the remembered pane choice on the server, so the pages and their loading screens first paint it right. */
export default async function DsChatLayout({ children }: { children: React.ReactNode }) {
  return <RecentCollapsedProvider serverValue={await readRecentCollapsed()}>{children}</RecentCollapsedProvider>;
}
