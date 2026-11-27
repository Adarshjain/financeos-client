import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ q: {} as Record<string, unknown>, refetch: vi.fn() }));
vi.mock('@/lib/query/hooks/useRewardTrackers', () => ({ useMilestoneTracker: () => ({ refetch: state.refetch, ...state.q }) }));

import { milestone } from '../reward-trackers/trackerFixtures';
import { bodyProps, NOW } from '../testFixtures';
import { MilestoneTrackerBody } from './MilestoneTrackerBody';

const show = () => render(<MilestoneTrackerBody {...bodyProps('milestone_tracker', { milestoneId: 'm1' })} />);
const ok = (over = {}) => (state.q = { data: milestone(over), isLoading: false, error: null });

beforeEach(() => {
  vi.clearAllMocks();
  state.q = {};
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});
afterEach(() => vi.useRealTimers());

describe('MilestoneTrackerBody', () => {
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

  it('in progress: the figure of the threshold, what is to go, the days left and what it pays', () => {
    ok();
    show();
    expect(screen.getByText('Annual bonus')).toBeInTheDocument();
    expect(screen.getByText('₹1,50,000 of ₹3,00,000')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(screen.getByTestId('milestone-tracker-togo')).toHaveTextContent('₹1,50,000 to go');
    expect(screen.getByTestId('tracker-ends')).toHaveTextContent('Ends 31 Dec · 40 days left');
    expect(screen.getByTestId('milestone-tracker-pays')).toHaveTextContent('Pays ₹2,000');
    expect(screen.queryByText('Reached')).toBeNull();
  });

  it('a transaction-count milestone counts, it does not show money', () => {
    ok({ basis: 'TXN_COUNT', threshold: 20, progress: 12, remaining: 8, payoutType: 'INFO_TRACKER', payoutValue: null, payoutValueInr: null });
    show();
    expect(screen.getByText('12 of 20')).toBeInTheDocument();
    expect(screen.getByTestId('milestone-tracker-togo')).toHaveTextContent('8 to go');
    expect(screen.queryByTestId('milestone-tracker-pays')).toBeNull();
  });

  it('reached: says so with the payout date, and no longer counts down', () => {
    ok({ achieved: true, progress: 300000, remaining: 0, payoutDate: '2026-12-15' });
    show();
    expect(screen.getByTestId('milestone-tracker-reached')).toHaveTextContent('Reached · Pays on 15 Dec');
    expect(screen.queryByTestId('milestone-tracker-togo')).toBeNull();
    expect(screen.queryByTestId('tracker-ends')).toBeNull();
  });

  it('reached without a payout date just says Reached', () => {
    ok({ achieved: true, progress: 300000, remaining: 0, payoutDate: null });
    show();
    expect(screen.getByTestId('milestone-tracker-reached').textContent).toBe('Reached');
  });

  it('a points payout shows the rupee value only when the points have one', () => {
    ok({ rewardType: 'POINTS', payoutValue: 5000, payoutValueInr: 1250 });
    const { unmount } = show();
    expect(screen.getByTestId('milestone-tracker-pays')).toHaveTextContent('Pays 5,000 pts ≈ ₹1,250');
    unmount();
    ok({ rewardType: 'POINTS', payoutValue: 5000, payoutValueInr: null });
    show();
    expect(screen.getByTestId('milestone-tracker-pays').textContent).toBe('Pays 5,000 pts');
  });

  it('explains a window that fell back to the calendar year', () => {
    ok({ fallback: 'CALENDAR_YEAR' });
    show();
    expect(screen.getByText('No anniversary date set, so this uses the calendar year.')).toBeInTheDocument();
  });

  it('says so when the milestone is gone, ended or not started', () => {
    ok({ status: 'GONE' });
    const gone = show();
    expect(screen.getByText('This milestone no longer exists.')).toBeInTheDocument();
    gone.unmount();
    ok({ status: 'ENDED' });
    const ended = show();
    expect(screen.getByText('This milestone has ended.')).toBeInTheDocument();
    ended.unmount();
    ok({ status: 'NOT_STARTED' });
    show();
    expect(screen.getByText('This milestone has not started.')).toBeInTheDocument();
  });

  it('an OK milestone with null figures shows no empty "of", no bar and no "to go"', () => {
    ok({ progress: null, threshold: null, remaining: null });
    show();
    expect(screen.getByText('Annual bonus')).toBeInTheDocument();
    expect(screen.queryByText(/ of /)).toBeNull();
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.queryByTestId('milestone-tracker-togo')).toBeNull();
    expect(screen.getByTestId('tracker-ends')).toBeInTheDocument();
  });

  it('a progress without a threshold shows the progress alone and no bar', () => {
    ok({ threshold: null, remaining: null });
    show();
    expect(screen.getByText('₹1,50,000')).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).toBeNull();
  });
});
