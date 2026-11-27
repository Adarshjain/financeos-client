import { render } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ tracker: undefined as unknown, accounts: undefined as unknown }));
vi.mock('@/lib/query/hooks/useRewardTrackers', () => ({
  useRuleTracker: () => ({ data: state.tracker }),
  useMilestoneTracker: () => ({ data: state.tracker }),
  useCapTracker: () => ({ data: state.tracker }),
}));
vi.mock('@/lib/query/hooks/useAccounts', () => ({ useAccounts: () => ({ data: state.accounts }) }));

import { NOW } from '../testFixtures';
import { cap, milestone, rule } from './trackerFixtures';
import { CapTrackerSubtitle, MilestoneTrackerSubtitle, RewardsTotalSubtitle, RuleTrackerSubtitle } from './TrackerSubtitles';

const text = (node: React.ReactElement) => {
  const view = render(<p data-testid="s">{node}</p>);
  const out = view.getByTestId('s').textContent;
  view.unmount();
  return out;
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  state.accounts = [{ id: 'a1', name: 'Test Card' }];
});
afterEach(() => vi.useRealTimers());

describe('reward tracker subtitles', () => {
  it('a tracker reads the card name, then the window as a date range', () => {
    state.tracker = rule();
    expect(text(<RuleTrackerSubtitle id="r1" />)).toBe('Test Card · 1 Nov – 30 Nov');
    state.tracker = milestone();
    expect(text(<MilestoneTrackerSubtitle id="m1" />)).toBe('Test Card · 1 Jan – 31 Dec');
    state.tracker = cap();
    expect(text(<CapTrackerSubtitle id="c1" />)).toBe('Test Card · 1 Nov – 30 Nov');
  });

  it('is empty while loading and for a tracker that is gone', () => {
    state.tracker = undefined;
    expect(text(<RuleTrackerSubtitle id="r1" />)).toBe('');
    state.tracker = rule({ status: 'GONE' });
    expect(text(<RuleTrackerSubtitle id="r1" />)).toBe('');
  });

  it('the rewards total reads the period, then the card or All cards', () => {
    expect(text(<RewardsTotalSubtitle period="previous_month" accountId={null} />)).toBe('Last month · All cards');
    expect(text(<RewardsTotalSubtitle period="current_fy" accountId="a1" />)).toBe('This financial year · Test Card');
    expect(text(<RewardsTotalSubtitle period="prev_fy" accountId={null} />)).toBe('Last financial year · All cards');
    expect(text(<RewardsTotalSubtitle period="last_12_months" accountId={null} />)).toBe('Last 12 months · All cards');
    expect(text(<RewardsTotalSubtitle period="this_month" accountId={null} />)).toBe('This month · All cards');
  });
});
