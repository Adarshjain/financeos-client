import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const cookie = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock('./recentCollapsedCookie', () => ({ readRecentCollapsed: cookie.read }));

import DsChatLayout from '@/app/(ds)/(app)/chat/layout';

import { RecentCollapsedProvider, useRecentCollapsed } from './RecentCollapsedProvider';
import { resetRecentChoiceForTests } from './recentCollapsedSave';

function Probe() {
  const [collapsed, setCollapsed] = useRecentCollapsed();
  return <button onClick={() => setCollapsed(!collapsed)}>{collapsed ? 'collapsed' : 'expanded'}</button>;
}

const mount = (serverValue: boolean) =>
  render(
    <RecentCollapsedProvider serverValue={serverValue}>
      <Probe />
    </RecentCollapsedProvider>,
  );

const state = () => screen.getByRole('button').textContent;

beforeEach(() => {
  resetRecentChoiceForTests();
  document.cookie = 'FINANCEOS_CHAT_RECENT_COLLAPSED=; path=/; max-age=0';
});

describe('RecentCollapsedProvider', () => {
  it('starts from the server value', () => {
    const { unmount } = mount(true);
    expect(state()).toBe('collapsed');
    unmount();
    mount(false);
    expect(state()).toBe('expanded');
  });

  it('keeps a toggled choice when a page with the old server value mounts again', () => {
    const { unmount } = mount(false);
    fireEvent.click(screen.getByRole('button'));
    expect(state()).toBe('collapsed');
    expect(document.cookie).toContain('FINANCEOS_CHAT_RECENT_COLLAPSED=1');
    unmount();
    mount(false);
    expect(state()).toBe('collapsed');
  });

  it('is local state starting expanded without a provider', () => {
    render(<Probe />);
    expect(state()).toBe('expanded');
    fireEvent.click(screen.getByRole('button'));
    expect(state()).toBe('collapsed');
  });

  it('gets the remembered cookie from the chat layout', async () => {
    cookie.read.mockResolvedValue(true);
    render(await DsChatLayout({ children: <Probe /> }));
    expect(state()).toBe('collapsed');
  });
});
