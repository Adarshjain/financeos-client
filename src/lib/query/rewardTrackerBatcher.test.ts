import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/query/actions/rewardTrackerActions', () => ({ loadRewardTrackers: vi.fn() }));

import type { RewardTrackersRequest, RewardTrackersResponse } from '@/lib/rewardTrackers.types';

import { createTrackerBatcher } from './rewardTrackerBatcher';

const answer = (req: RewardTrackersRequest): RewardTrackersResponse => ({
  asOf: '2026-10-10',
  rules: (req.ruleIds ?? []).map((id) => ({ id: id!, status: 'OK', name: `rule ${id}` })),
  milestones: (req.milestoneIds ?? []).map((id) => ({ id: id!, status: 'OK', name: `milestone ${id}` })),
  caps: (req.capBucketIds ?? []).map((id) => ({ id: id!, status: 'OK', name: `cap ${id}` })),
  totals: (req.totals ?? []).map((t) => ({ period: t.period ?? '', status: 'OK', accountId: t.accountId ?? null, cards: [] })),
});

describe('the reward tracker batcher', () => {
  it('sends the items queued in one tick as one request and hands each caller its own item', async () => {
    const send = vi.fn(async (req: RewardTrackersRequest) => answer(req));
    const { load } = createTrackerBatcher(send);
    const [r1, r2, m1, c1, t1] = await Promise.all([
      load({ kind: 'rule', id: 'r1' }),
      load({ kind: 'rule', id: 'r2' }),
      load({ kind: 'milestone', id: 'm1' }),
      load({ kind: 'cap', id: 'c1' }),
      load({ kind: 'total', period: 'this_month', accountId: 'a1' }),
    ]);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith({
      ruleIds: ['r1', 'r2'],
      milestoneIds: ['m1'],
      capBucketIds: ['c1'],
      totals: [{ period: 'this_month', accountId: 'a1' }],
    });
    expect([r1.name, r2.name, m1.name, c1.name]).toEqual(['rule r1', 'rule r2', 'milestone m1', 'cap c1']);
    expect(t1.period).toBe('this_month');
  });

  it('asks for the same item once and answers every caller that wanted it', async () => {
    const send = vi.fn(async (req: RewardTrackersRequest) => answer(req));
    const { load } = createTrackerBatcher(send);
    const [a, b] = await Promise.all([load({ kind: 'rule', id: 'r1' }), load({ kind: 'rule', id: 'r1' })]);
    expect(send.mock.calls[0][0]).toEqual({ ruleIds: ['r1'] });
    expect(a).toBe(b);
  });

  it('leaves the card out of a total for all cards', async () => {
    const send = vi.fn(async (req: RewardTrackersRequest) => answer(req));
    await createTrackerBatcher(send).load({ kind: 'total', period: 'current_fy' });
    expect(send.mock.calls[0][0]).toEqual({ totals: [{ period: 'current_fy' }] });
  });

  it('rejects every caller when the request fails', async () => {
    const send = vi.fn(async () => {
      throw new Error('down');
    });
    const { load } = createTrackerBatcher(send);
    const results = await Promise.allSettled([load({ kind: 'rule', id: 'r1' }), load({ kind: 'cap', id: 'c1' })]);
    expect(results.map((r) => r.status)).toEqual(['rejected', 'rejected']);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('sends a new request for a later tick', async () => {
    const send = vi.fn(async (req: RewardTrackersRequest) => answer(req));
    const { load } = createTrackerBatcher(send);
    await load({ kind: 'rule', id: 'r1' });
    await load({ kind: 'rule', id: 'r2' });
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[1][0]).toEqual({ ruleIds: ['r2'] });
  });

  it('splits more than 50 items into requests of at most 50', async () => {
    const send = vi.fn(async (req: RewardTrackersRequest) => answer(req));
    const { load } = createTrackerBatcher(send);
    await Promise.all(Array.from({ length: 60 }, (_, i) => load({ kind: 'rule', id: `r${i}` })));
    expect(send.mock.calls.map((c) => c[0].ruleIds?.length)).toEqual([50, 10]);
  });

  it('an item missing from the answer rejects only that caller', async () => {
    const send = vi.fn(async (req: RewardTrackersRequest) => ({ ...answer(req), rules: answer(req).rules.slice(0, 1) }));
    const { load } = createTrackerBatcher(send);
    const [first, second, milestone] = await Promise.allSettled([
      load({ kind: 'rule', id: 'r1' }),
      load({ kind: 'rule', id: 'r2' }),
      load({ kind: 'milestone', id: 'm1' }),
    ]);
    expect([first.status, second.status, milestone.status]).toEqual(['fulfilled', 'rejected', 'fulfilled']);
  });

  it('different totals, and the same period with and without a card, each get their own item', async () => {
    const send = vi.fn(async (req: RewardTrackersRequest) => answer(req));
    const { load } = createTrackerBatcher(send);
    const [month, year, all, one] = await Promise.all([
      load({ kind: 'total', period: 'this_month' }),
      load({ kind: 'total', period: 'current_fy' }),
      load({ kind: 'total', period: 'prev_fy' }),
      load({ kind: 'total', period: 'prev_fy', accountId: 'a1' }),
    ]);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0].totals).toEqual([
      { period: 'this_month' },
      { period: 'current_fy' },
      { period: 'prev_fy' },
      { period: 'prev_fy', accountId: 'a1' },
    ]);
    expect([month.period, year.period, all.period, one.period]).toEqual(['this_month', 'current_fy', 'prev_fy', 'prev_fy']);
    expect(all.accountId).toBeNull();
    expect(one.accountId).toBe('a1');
  });

  it('splits 60 mixed items into two requests and every caller gets its own item', async () => {
    const send = vi.fn(async (req: RewardTrackersRequest) => answer(req));
    const { load } = createTrackerBatcher(send);
    const rules = Array.from({ length: 30 }, (_, i) => load({ kind: 'rule', id: `r${i}` }));
    const milestones = Array.from({ length: 30 }, (_, i) => load({ kind: 'milestone', id: `m${i}` }));
    const [ruleResults, milestoneResults] = await Promise.all([Promise.all(rules), Promise.all(milestones)]);
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls.map((c) => (c[0].ruleIds?.length ?? 0) + (c[0].milestoneIds?.length ?? 0))).toEqual([50, 10]);
    expect(ruleResults.map((r) => r.name)).toEqual(Array.from({ length: 30 }, (_, i) => `rule r${i}`));
    expect(milestoneResults.map((m) => m.name)).toEqual(Array.from({ length: 30 }, (_, i) => `milestone m${i}`));
  });
});
