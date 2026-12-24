import { RECENT_COLLAPSED_COOKIE } from './recentCollapsedName';

// What this tab last chose. A page served from the router cache carries the value from before a toggle; this one is newer.
let clientChoice: boolean | undefined;

/** This tab's choice; undefined until it toggles (always on the server and on a hard load). */
export function recentChoice(): boolean | undefined {
  return clientChoice;
}

/** Tests only: forget this tab's choice. */
export function resetRecentChoiceForTests(): void {
  clientChoice = undefined;
}

/** Client side: remembers this device's choice for a year. */
export function saveRecentCollapsed(collapsed: boolean): void {
  clientChoice = collapsed;
  try {
    document.cookie = `${RECENT_COLLAPSED_COOKIE}=${collapsed ? '1' : '0'}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax${
      window.location.protocol === 'https:' ? '; secure' : ''
    }`;
  } catch {
    // Cookies blocked: the choice still holds until the page reloads.
  }
}
