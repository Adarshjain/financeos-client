import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ q: {} as Record<string, unknown>, refetch: vi.fn(), args: [] as unknown[] }));
vi.mock('@/lib/query/hooks/useRewardTrackers', () => ({
  useRewardsTotalTracker: (...args: unknown[]) => {
    state.args = args;
    return { refetch: state.refetch, ...state.q };
  },
}));
vi.mock('@/features/reports/underlying/LazyReportUnderlyingDialogs', () => ({
  LazyReportUnderlyingDialog: (p: { request: unknown; onClose: () => void }) => (
    <button type="button" data-testid="drill" data-request={JSON.stringify(p.request)} onClick={p.onClose} />
  ),
}));

import { total } from '../reward-trackers/trackerFixtures';
import { bodyProps } from '../testFixtures';
import { RewardsTotalBody } from './RewardsTotalBody';

const show = (params: Record<string, unknown> = {}) => render(<RewardsTotalBody {...bodyProps('rewards_total', params)} />);
const ok = (over = {}) => (state.q = { data: total(over), isLoading: false, error: null });

beforeEach(() => {
  vi.clearAllMocks();
  state.q = {};
});

describe('RewardsTotalBody', () => {
  it('shows the skeleton while loading', () => {
    state.q = { data: undefined, isLoading: true, error: null };
    show();
    expect(screen.getByTestId('widget-skeleton')).toBeInTheDocument();
  });

  it('names what failed and retries', async () => {
    state.q = { data: undefined, isLoading: false, error: new Error('Server down') };
    show();
    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't load this widget");
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(state.refetch).toHaveBeenCalled();
  });

  it('asks for the financial year of all cards unless told otherwise, and for the picked period and card', () => {
    ok();
    show();
    expect(state.args).toEqual(['current_fy', null]);
    show({ period: 'previous_month', accountId: 'a1' });
    expect(state.args).toEqual(['previous_month', 'a1']);
  });

  it('shows the rupee value; opening it lists the reward lines of the period on every card', async () => {
    ok();
    show();
    await userEvent.click(screen.getByRole('button', { name: '₹12,000' }));
    expect(JSON.parse(screen.getByTestId('drill').getAttribute('data-request')!)).toEqual({
      type: 'KPI',
      datasource: 'reward_earnings',
      definition: {
        measure: 'valueInr',
        aggregation: 'sum',
        filters: [{ field: 'effectiveDate', operator: 'between', value: { from: '2026-04-01', to: '2027-03-31' } }],
        comparison: { enabled: false },
      },
    });
  });

  it('the drill adds the card when one is picked', async () => {
    ok({ accountId: 'a1', accountName: 'Test Card' });
    show({ accountId: 'a1' });
    await userEvent.click(screen.getByRole('button', { name: '₹12,000' }));
    const filters = JSON.parse(screen.getByTestId('drill').getAttribute('data-request')!).definition.filters;
    expect(filters).toEqual([
      { field: 'effectiveDate', operator: 'between', value: { from: '2026-04-01', to: '2027-03-31' } },
      { field: 'card', operator: 'is', value: 'a1' },
    ]);
  });

  it('lists points with no rupee value, naming the card only when several cards are listed', () => {
    ok({
      cards: [
        { accountId: 'a1', accountName: 'Test Card', cashInr: 12000, points: 0, valueInr: 12000 },
        { accountId: 'a2', accountName: 'Other Card', cashInr: 0, points: 18000, pointsValueInr: null, valueInr: 0 },
        { accountId: 'a3', accountName: 'Valued Card', cashInr: 0, points: 4000, pointsValueInr: 1000, valueInr: 1000 },
      ],
    });
    const { unmount } = show();
    const lines = screen.getAllByTestId('rewards-total-unvalued');
    expect(lines).toHaveLength(1);
    expect(lines[0]).toHaveTextContent('+ 18,000 points not valued on Other Card');
    unmount();
    ok({ cards: [{ accountId: 'a2', accountName: 'Other Card', cashInr: 0, points: 18000, pointsValueInr: null, valueInr: 0 }] });
    show();
    expect(screen.getByTestId('rewards-total-unvalued').textContent).toBe('+ 18,000 points not valued');
  });

  it('shows the empty state when nothing was earned', () => {
    ok({ valueInr: 0, cashInr: 0, cards: [] });
    show();
    expect(screen.getByText('No rewards in this period')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('keeps the figure when only unvalued points were earned', () => {
    ok({ valueInr: 0, cashInr: 0, cards: [{ accountId: 'a2', accountName: 'Other Card', cashInr: 0, points: 500, pointsValueInr: null, valueInr: 0 }] });
    show();
    expect(screen.queryByText('No rewards in this period')).toBeNull();
    expect(screen.getByTestId('rewards-total-unvalued')).toBeInTheDocument();
  });

  it('says so when the card is closed or gone', () => {
    ok({ status: 'GONE' });
    show({ accountId: 'a1' });
    expect(screen.getByText('This card is closed or no longer exists.')).toBeInTheDocument();
  });

  it('a null value is not an empty period: no figure, no empty state, and the unvalued points still show', () => {
    ok({ valueInr: null, cards: [{ accountId: 'a2', accountName: 'Other Card', cashInr: 0, points: 500, pointsValueInr: null, valueInr: 0 }] });
    show();
    expect(screen.queryByText('No rewards in this period')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByTestId('rewards-total-unvalued')).toBeInTheDocument();
  });

  it('a null value with nothing unvalued shows neither a figure nor the empty state', () => {
    ok({ valueInr: null, cards: [] });
    show();
    expect(screen.queryByText('No rewards in this period')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
