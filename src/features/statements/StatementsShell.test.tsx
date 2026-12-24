import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { StatementsShell } from './StatementsShell';

vi.mock('next/navigation', () => ({
  usePathname: () => '/statements',
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/lib/query/hooks/useNotifications', () => ({
  useNotificationSummary: () => ({ data: { unread: 0 } }),
  useNotificationFeed: () => ({ data: undefined, isLoading: false, error: null, refetch: vi.fn() }),
  useNotificationMutations: () => ({ markRead: { mutate: vi.fn() } }),
}));

describe('StatementsShell', () => {
  it('titles the page Statements under Money and renders its children', () => {
    render(
      <StatementsShell>
        <p>page body</p>
      </StatementsShell>,
    );
    expect(screen.getAllByText('Statements').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Money').length).toBeGreaterThan(0);
    expect(screen.getByText('page body')).toBeTruthy();
  });
});
