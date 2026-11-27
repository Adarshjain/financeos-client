import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ q: {} as Record<string, unknown>, refetch: vi.fn() }));
vi.mock('@/lib/query/hooks/useRewardTrackers', () => ({ useRuleTracker: () => ({ refetch: state.refetch, ...state.q }) }));
vi.mock('@/features/reports/underlying/LazyReportUnderlyingDialogs', () => ({
  LazyReportUnderlyingDialog: (p: { request: unknown; title: string; onClose: () => void }) => (
    <button type="button" data-testid="drill" data-request={JSON.stringify(p.request)} data-title={p.title} onClick={p.onClose} />
  ),
}));

import { rule } from '../reward-trackers/trackerFixtures';
import { bodyProps, NOW } from '../testFixtures';
import { RuleTrackerBody } from './RuleTrackerBody';

const show = () => render(<RuleTrackerBody {...bodyProps('rule_tracker', { ruleId: 'r1' })} />);
const ok = (over = {}) => (state.q = { data: rule(over), isLoading: false, error: null });

beforeEach(() => {
  vi.clearAllMocks();
  state.q = {};
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});
afterEach(() => vi.useRealTimers());

describe('RuleTrackerBody', () => {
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

  it('shows the name, the spend, what it earned and when the window ends', () => {
    ok();
    show();
    expect(screen.getByText('Dining 5%')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '₹20,000' })).toBeInTheDocument();
    expect(screen.getByTestId('rule-tracker-earned')).toHaveTextContent('Earned ₹1,000');
    expect(screen.getByTestId('tracker-ends')).toHaveTextContent('Ends 30 Nov · 12 days left');
    expect(screen.queryByTestId('rule-tracker-cap')).toBeNull();
    expect(screen.queryByTestId('tracker-fallback')).toBeNull();
  });

  it('says "Ends today" on the last day', () => {
    ok({ daysLeft: 0 });
    show();
    expect(screen.getByTestId('tracker-ends')).toHaveTextContent('Ends today');
  });

  it('opens the underlying transactions with the card, rule and window as filters', async () => {
    ok();
    show();
    await userEvent.click(screen.getByRole('button', { name: '₹20,000' }));
    const drill = screen.getByTestId('drill');
    expect(JSON.parse(drill.getAttribute('data-request')!)).toEqual({
      type: 'KPI',
      datasource: 'reward_earnings',
      definition: {
        measure: 'basis',
        aggregation: 'sum',
        filters: [
          { field: 'card', operator: 'is', value: 'a1' },
          { field: 'rule', operator: 'is', value: 'r1' },
          { field: 'effectiveDate', operator: 'between', value: { from: '2026-11-01', to: '2026-11-30' } },
        ],
        comparison: { enabled: false },
      },
    });
    await userEvent.click(drill);
    expect(screen.queryByTestId('drill')).toBeNull();
  });

  it('points with a rupee value show both; points without one show the points only', () => {
    ok({ unit: 'POINTS', earned: 4000, earnedValueInr: 1000, pointValueInr: 0.25 });
    const { unmount } = show();
    expect(screen.getByTestId('rule-tracker-earned')).toHaveTextContent('Earned 4,000 pts ≈ ₹1,000');
    unmount();
    ok({ unit: 'POINTS', earned: 4000, earnedValueInr: null, pointValueInr: null });
    show();
    expect(screen.getByTestId('rule-tracker-earned').textContent).toBe('Earned 4,000 pts');
  });

  it('a cap with spend left shows the bar, the caption and the spend that reaches it', () => {
    ok({
      cap: {
        cap: 1000,
        unit: 'RUPEES',
        window: 'CALENDAR_MONTH',
        windowStart: '2026-11-01',
        windowEnd: '2026-11-30',
        fallback: null,
        sharedRuleCount: 1,
        usage: [{ used: 400, remaining: 600, spendToMax: 12000 }],
      },
    });
    show();
    const cap = screen.getByTestId('rule-tracker-cap');
    expect(within(cap).getByText('₹400 of ₹1,000 cap')).toBeInTheDocument();
    expect(within(cap).getByRole('progressbar')).toBeInTheDocument();
    expect(within(cap).getByText('₹12,000 more spend reaches the cap')).toBeInTheDocument();
    expect(within(cap).queryByText('Cap reached')).toBeNull();
    expect(within(cap).queryByText(/Shared with/)).toBeNull();
  });

  it('a cap that is used up says so instead of the spend still to go', () => {
    ok({
      cap: {
        cap: 1000,
        unit: 'RUPEES',
        window: 'CALENDAR_MONTH',
        windowStart: '2026-11-01',
        windowEnd: '2026-11-30',
        sharedRuleCount: 1,
        usage: [{ used: 1000, remaining: 0, spendToMax: 0 }],
      },
    });
    show();
    expect(screen.getByText('Cap reached')).toBeInTheDocument();
    expect(screen.queryByText(/more spend reaches/)).toBeNull();
  });

  it('a shared cap names how many other rules draw from it', () => {
    const cap = (n: number) => ({
      cap: 5000,
      unit: 'POINTS',
      window: 'CALENDAR_MONTH' as const,
      windowStart: '2026-11-01',
      windowEnd: '2026-11-30',
      sharedRuleCount: n,
      usage: [{ used: 500, remaining: 4500, spendToMax: 9000 }],
    });
    ok({ cap: cap(3) });
    const { unmount } = show();
    expect(screen.getByText('Shared with 2 other rules')).toBeInTheDocument();
    expect(screen.getByText('500 pts of 5,000 pts cap')).toBeInTheDocument();
    unmount();
    ok({ cap: cap(2) });
    show();
    expect(screen.getByText('Shared with 1 other rule')).toBeInTheDocument();
  });

  it('a per-cardholder cap shows one bar per cardholder with the name in front, and the cap\'s own dates when its window differs', () => {
    ok({
      cap: {
        cap: 1000,
        unit: 'RUPEES',
        window: 'QUARTER' as const,
        windowStart: '2026-10-01',
        windowEnd: '2026-12-31',
        sharedRuleCount: 1,
        usage: [
          { cardholderId: 'h1', cardholderLabel: 'Asha', used: 100, remaining: 900, spendToMax: 5000 },
          { cardholderId: 'h2', cardholderLabel: 'Ravi', used: 1000, remaining: 0, spendToMax: 0 },
        ],
      },
    });
    show();
    const rows = screen.getAllByTestId('rule-tracker-usage');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('Asha · ₹100 of ₹1,000 cap · 1 Oct – 31 Dec');
    expect(rows[1]).toHaveTextContent('Ravi');
    expect(within(rows[1]).getByText('Cap reached')).toBeInTheDocument();
  });

  it('explains a window that fell back to the calendar month or year', () => {
    ok({ fallback: 'CALENDAR_MONTH' });
    const { unmount } = show();
    expect(screen.getByText('No statement yet, so this uses the calendar month.')).toBeInTheDocument();
    unmount();
    ok({ fallback: 'CALENDAR_YEAR' });
    show();
    expect(screen.getByText('No anniversary date set, so this uses the calendar year.')).toBeInTheDocument();
  });

  it('says so when the rule is gone, ended or not started, without figures', () => {
    ok({ status: 'GONE' });
    const gone = show();
    expect(screen.getByText('This rule no longer exists.')).toBeInTheDocument();
    gone.unmount();
    ok({ status: 'ENDED', activeTo: '2026-10-31' });
    const ended = show();
    expect(screen.getByText('This rule ended on 31 Oct.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /₹/ })).toBeNull();
    ended.unmount();
    ok({ status: 'NOT_STARTED', activeFrom: '2026-12-01' });
    show();
    expect(screen.getByText('This rule starts on 1 Dec.')).toBeInTheDocument();
  });

  it('an OK rule with no spend or earned figure omits those lines, never printing ₹0, and keeps the rest', () => {
    ok({ spend: null, earned: null, earnedValueInr: null });
    show();
    expect(screen.getByText('Dining 5%')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /₹/ })).toBeNull();
    expect(screen.queryByTestId('rule-tracker-earned')).toBeNull();
    expect(screen.queryByText(/₹0|0 pts/)).toBeNull();
    expect(screen.getByTestId('tracker-ends')).toBeInTheDocument();
  });
});
