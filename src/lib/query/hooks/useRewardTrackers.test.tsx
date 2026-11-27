import { waitFor } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// The actions run in-process here and reach the API through the same mocked `api` the other query tests drive.
vi.mock('@/lib/api/server', async () => ({ serverApi: (await import('@/lib/api/client')).api }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
const api = vi.hoisted(() => ({ GET: vi.fn(), POST: vi.fn(), PUT: vi.fn(), DELETE: vi.fn() }));
vi.mock('@/lib/api/client', async (orig) => ({ ...(await orig<typeof import('@/lib/api/client')>()), api }));

import { renderWithQuery } from '@/test/renderWithQuery';

import { useMilestoneTracker, useRewardsTotalTracker, useRuleTracker } from './useRewardTrackers';

function Tiles() {
  const rule = useRuleTracker('r1');
  const ruleAgain = useRuleTracker('r1');
  const milestone = useMilestoneTracker('m1');
  const total = useRewardsTotalTracker('current_fy', null);
  return (
    <p data-testid="out">
      {[rule.data?.name, ruleAgain.data?.name, milestone.data?.name, total.data?.period].join('|')}
    </p>
  );
}

beforeEach(() => vi.clearAllMocks());

describe('the reward tracker hooks', () => {
  it('tiles mounting together share one POST /rewards/trackers and each reads its own item', async () => {
    api.POST.mockResolvedValue({
      data: {
        asOf: '2026-10-10',
        rules: [{ id: 'r1', status: 'OK', name: 'Dining 5%' }],
        milestones: [{ id: 'm1', status: 'OK', name: 'Annual bonus' }],
        caps: [],
        totals: [{ period: 'current_fy', status: 'OK', cards: [] }],
      },
    });
    const { getByTestId } = renderWithQuery(<Tiles />);
    await waitFor(() => expect(getByTestId('out')).toHaveTextContent('Dining 5%|Dining 5%|Annual bonus|current_fy'));
    expect(api.POST).toHaveBeenCalledTimes(1);
    expect(api.POST).toHaveBeenCalledWith('/api/v1/rewards/trackers', {
      body: { ruleIds: ['r1'], milestoneIds: ['m1'], totals: [{ period: 'current_fy' }] },
    });
  });
});
