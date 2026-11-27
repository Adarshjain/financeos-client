import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ q: {} as Record<string, unknown>, refetch: vi.fn() }));
vi.mock('@/lib/query/hooks/useRewardTrackers', () => ({ useCapTracker: () => ({ refetch: state.refetch, ...state.q }) }));

import { cap } from '../reward-trackers/trackerFixtures';
import { bodyProps, NOW } from '../testFixtures';
import { CapTrackerBody } from './CapTrackerBody';

const show = () => render(<CapTrackerBody {...bodyProps('cap_tracker', { capBucketId: 'c1' })} />);
const ok = (over = {}) => (state.q = { data: cap(over), isLoading: false, error: null });

beforeEach(() => {
  vi.clearAllMocks();
  state.q = {};
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});
afterEach(() => vi.useRealTimers());

describe('CapTrackerBody', () => {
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

  it('shows what is used, what is left, the rules that use it and when the window ends', () => {
    ok();
    show();
    expect(screen.getByText('Online cap')).toBeInTheDocument();
    expect(screen.getByText('₹800 of ₹1,000')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(screen.getByText('₹200 left')).toBeInTheDocument();
    expect(screen.getByTestId('cap-tracker-rules')).toHaveTextContent('Used by Online 5%, Travel 3%');
    expect(screen.getByTestId('tracker-ends')).toHaveTextContent('Ends 30 Nov · 12 days left');
  });

  it('a points cap counts points', () => {
    ok({ unit: 'POINTS', cap: 5000, usage: [{ used: 500, remaining: 4500 }] });
    show();
    expect(screen.getByText('500 pts of 5,000 pts')).toBeInTheDocument();
    expect(screen.getByText('4,500 pts left')).toBeInTheDocument();
  });

  it('a used-up cap says Cap reached instead of what is left', () => {
    ok({ usage: [{ used: 1000, remaining: 0 }] });
    show();
    expect(screen.getByText('Cap reached')).toBeInTheDocument();
    expect(screen.queryByText(/₹[0-9,]+ left/)).toBeNull();
  });

  it('a per-cardholder cap has one bar per cardholder, named', () => {
    ok({
      usage: [
        { cardholderId: 'h1', cardholderLabel: 'Asha', used: 100, remaining: 900 },
        { cardholderId: 'h2', cardholderLabel: 'Ravi', used: 300, remaining: 700 },
      ],
    });
    show();
    expect(screen.getAllByTestId('cap-tracker-usage')).toHaveLength(2);
    expect(screen.getByText('Asha')).toBeInTheDocument();
    expect(screen.getByText('Ravi')).toBeInTheDocument();
  });

  it('says so when no rule uses the cap', () => {
    ok({ ruleNames: [] });
    show();
    expect(screen.getByText('No rule uses this cap yet.')).toBeInTheDocument();
    expect(screen.queryByTestId('cap-tracker-rules')).toBeNull();
  });

  it('explains a window that fell back to the calendar month', () => {
    ok({ fallback: 'CALENDAR_MONTH' });
    show();
    expect(screen.getByText('No statement yet, so this uses the calendar month.')).toBeInTheDocument();
  });

  it('says so when the cap is gone', () => {
    ok({ status: 'GONE' });
    show();
    expect(screen.getByText('This cap no longer exists.')).toBeInTheDocument();
  });

  it('an OK cap with no cap amount shows what is used without "of" and no bar', () => {
    ok({ cap: null });
    show();
    expect(screen.getByText('₹800')).toBeInTheDocument();
    expect(screen.queryByText(/ of /)).toBeNull();
    expect(screen.queryByRole('progressbar')).toBeNull();
  });
});
