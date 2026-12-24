import { cookies } from 'next/headers';

import { RECENT_COLLAPSED_COOKIE } from './recentCollapsedName';

/** Server side: whether this device collapsed the recent chats pane, so the first paint is already right. */
export async function readRecentCollapsed(): Promise<boolean> {
  return (await cookies()).get(RECENT_COLLAPSED_COOKIE)?.value === '1';
}
