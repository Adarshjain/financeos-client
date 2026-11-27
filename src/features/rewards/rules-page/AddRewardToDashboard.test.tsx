import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// The actions run in-process here and reach the API through the same mocked `api` these tests already drive.
vi.mock('@/lib/api/server', async () => ({ serverApi: (await import('@/lib/api/client')).api }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
const api = vi.hoisted(() => ({ GET: vi.fn(), POST: vi.fn(), PUT: vi.fn(), DELETE: vi.fn() }));
vi.mock('@/lib/api/client', async (orig) => ({ ...(await orig<typeof import('@/lib/api/client')>()), api }));
const toast = vi.fn();
vi.mock('@/components/ds/Toast/Toast', async (orig) => ({
  ...(await orig<typeof import('@/components/ds/Toast/Toast')>()),
  showToast: (...args: unknown[]) => toast(...args),
}));

import type { DashboardResponse } from '@/lib/dashboards.types';
import { renderWithQuery } from '@/test/renderWithQuery';

import { AddRewardToDashboard, hasTracker } from './AddRewardToDashboard';

const user = userEvent.setup({ pointerEventsCheck: 0 });
const layout = { x: 0, y: 0, w: 25, h: 24 };
const tracker = (id: string, key: string, params: Record<string, unknown>) => ({ id, kind: 'builtin', builtinKey: key, params, title: null, layout });
const home = { id: 'd1', name: 'Home', description: null, isDefault: true, widgets: [tracker('w1', 'milestone_tracker', { milestoneId: 'm1' })] };
const money = { id: 'd2', name: 'Money overview', description: null, isDefault: false, widgets: [] as unknown[] };
const catalog = [{ key: 'milestone_tracker', label: 'Milestone tracker', category: 'cards_rewards', kind: 'component', minW: 25, params: [] }];

beforeEach(() => {
  vi.clearAllMocks();
  api.GET.mockImplementation(async (path: string, init?: { params?: { path?: { id?: string } } }) => {
    if (path === '/api/v1/dashboards') return { data: [home, money] };
    if (path === '/api/v1/dashboards/builtins') return { data: catalog };
    return { data: init?.params?.path?.id === 'd1' ? home : money };
  });
  api.PUT.mockImplementation(async (_p: string, { body }: { body: { widgets: unknown[] } }) => ({ data: { ...money, widgets: body.widgets } }));
});

describe('hasTracker', () => {
  const dash = (widgets: unknown[]) => ({ widgets }) as unknown as DashboardResponse;

  it('is true only for the same tracker of the same object', () => {
    const d = dash([tracker('w1', 'rule_tracker', { ruleId: 'r1' })]);
    expect(hasTracker(d, 'rule', 'r1')).toBe(true);
    expect(hasTracker(d, 'rule', 'r2')).toBe(false);
    expect(hasTracker(d, 'milestone', 'r1')).toBe(false);
    expect(hasTracker(dash([tracker('w2', 'cap_tracker', { capBucketId: 'c1' })]), 'cap', 'c1')).toBe(true);
  });
});

describe('AddRewardToDashboard', () => {
  const open = async (onClose = vi.fn()) => {
    renderWithQuery(<AddRewardToDashboard target={{ kind: 'milestone', id: 'm1', name: 'Annual bonus' }} onClose={onClose} />);
    const dialog = await screen.findByRole('dialog');
    await user.click(await within(dialog).findByRole('combobox'));
    return { dialog, onClose };
  };

  it('names the object and disables the dashboards that already show it', async () => {
    const { dialog } = await open();
    expect(within(dialog).getByText('Annual bonus becomes a widget at the bottom of the dashboard.')).toBeInTheDocument();
    const homeOption = (await screen.findAllByText('Home')).map((el) => el.closest('[role="option"]')).find(Boolean)!;
    expect(homeOption).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByText('Money overview').closest('[role="option"]')).not.toHaveAttribute('aria-disabled', 'true');
  });

  it('adds the milestone tracker with its param to the chosen dashboard, toasts with Undo and closes', async () => {
    const { dialog, onClose } = await open();
    await user.click(await screen.findByText('Money overview', { selector: '[role="option"] *, [role="option"]' }));
    await user.click(within(dialog).getByRole('button', { name: 'Add to dashboard' }));
    await waitFor(() => expect(api.PUT).toHaveBeenCalledTimes(1));
    const saved = (api.PUT.mock.calls[0] as [string, { params: { path: { id: string } }; body: { widgets: Array<{ builtinKey?: string; params?: unknown }> } }])[1];
    expect(saved.params.path.id).toBe('d2');
    expect(saved.body.widgets).toHaveLength(1);
    expect(saved.body.widgets[0]).toMatchObject({ builtinKey: 'milestone_tracker', params: { milestoneId: 'm1' } });
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    const options = toast.mock.calls.find((c) => c[0] === 'Added to Money overview')![1] as { action: { label: string } };
    expect(options.action.label).toBe('Undo');
  });

  it('with no dashboards the Select is empty and nothing can be added', async () => {
    api.GET.mockImplementation(async (path: string) => ({ data: path === '/api/v1/dashboards' ? [] : [] }));
    renderWithQuery(<AddRewardToDashboard target={{ kind: 'rule', id: 'r1', name: 'Dining 5%' }} onClose={vi.fn()} />);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('button', { name: 'Add to dashboard' })).toBeDisabled();
  });
});
