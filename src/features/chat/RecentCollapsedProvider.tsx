'use client';

import React from 'react';

import { recentChoice, saveRecentCollapsed } from './recentCollapsedSave';

type RecentCollapsed = [boolean, (collapsed: boolean) => void];

const RecentCollapsedContext = React.createContext<RecentCollapsed | null>(null);

/** Holds whether the desktop recent chats pane is collapsed, for the chat pages and their loading screens. */
export function RecentCollapsedProvider({ serverValue, children }: { serverValue: boolean; children: React.ReactNode }) {
  const [collapsed, setCollapsed] = React.useState(() => recentChoice() ?? serverValue);
  const set = React.useCallback((next: boolean) => {
    setCollapsed(next);
    saveRecentCollapsed(next);
  }, []);
  const value = React.useMemo<RecentCollapsed>(() => [collapsed, set], [collapsed, set]);
  return <RecentCollapsedContext.Provider value={value}>{children}</RecentCollapsedContext.Provider>;
}

/** The pane choice and its setter. Without a provider (tests, stories) it is local state that starts expanded. */
export function useRecentCollapsed(): RecentCollapsed {
  const shared = React.useContext(RecentCollapsedContext);
  const local = React.useState(false);
  return shared ?? local;
}
