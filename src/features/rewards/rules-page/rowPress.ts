import type React from 'react';

/**
 * Whether a click or key event that reached a row's handler is a press on the row itself. Events from the row's menu
 * (drawn in a portal, they bubble through React) and from its "More options" trigger (ListRow's key handler turns an
 * Enter or Space on it into a row click) are not.
 */
export function isRowPress(e: React.SyntheticEvent<HTMLElement>): boolean {
  const target = e.target as HTMLElement;
  return e.currentTarget.contains(target) && !target.closest('[aria-haspopup="menu"]');
}
