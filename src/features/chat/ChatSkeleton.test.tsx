import { render, screen } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }) }));
vi.mock('@/lib/query/hooks/useNotifications', () => ({
  useNotificationSummary: () => ({ data: { unread: 0 } }),
  useNotificationFeed: () => ({ data: undefined, isLoading: false, error: null, refetch: vi.fn() }),
  useNotificationMutations: () => ({ markRead: { mutate: vi.fn() } }),
}));

import { ChatSkeleton } from './ChatSkeleton';
import { RecentCollapsedProvider } from './RecentCollapsedProvider';
import { resetRecentChoiceForTests } from './recentCollapsedSave';

const mount = (collapsed: boolean, conversation?: boolean) =>
  render(
    <RecentCollapsedProvider serverValue={collapsed}>
      <ChatSkeleton conversation={conversation} />
    </RecentCollapsedProvider>,
  );

const pane = () => document.querySelector('.desk\\:w-72');

beforeEach(() => resetRecentChoiceForTests());

describe('ChatSkeleton', () => {
  it.each([false, true])('expanded draws the pane and the Recent chats action (conversation: %s)', (conversation) => {
    mount(false, conversation);
    expect(pane()).not.toBeNull();
    expect(pane()).not.toHaveClass('desk:hidden');
    expect(screen.getByRole('button', { name: 'Recent chats' })).toBeInTheDocument();
    expect(document.querySelector('.desk\\:max-w-container-md')).toBeNull();
  });

  it('collapsed conversation draws no pane', () => {
    mount(true, true);
    expect(pane()).toBeNull();
    expect(screen.getByRole('button', { name: 'Recent chats' })).toBeInTheDocument();
  });

  it('collapsed new chat hides the pane on desktop only', () => {
    mount(true);
    expect(pane()).toHaveClass('desk:hidden');
  });
});
