import { randomUUID } from 'node:crypto';

import { expectStatus } from '../fixtures/api';
import { istToday } from '../fixtures/dates';
import { createBucket, createMilestone, createRewardCard, createRewardRule, spend } from '../fixtures/seed/rewards';
import { builtinCatalog } from '../fixtures/seed/widgets';
import { expectUnauthenticated, newUser } from '../fixtures/tenancy';
import { expect, test } from '../fixtures/test';

const PATH = '/api/v1/rewards/trackers';

/** A card with a capped rule, a milestone and a cap, and 600 of spend today (the rule pays 1%). */
async function seedTrackers(api: Parameters<typeof createRewardCard>[0]) {
  const { account } = await createRewardCard(api, { name: 'Tracker Card' });
  const bucket = await createBucket(api, account.id, { name: 'Tracker cap', cap: 500, windowType: 'CALENDAR_MONTH', rewardType: 'CASH' });
  const rule = await createRewardRule(api, account.id, { name: 'Tracker rule', percentRate: 1, capBucketId: bucket.id });
  const milestone = await createMilestone(api, account.id, { name: 'Tracker milestone', threshold: 10000, windowType: 'CALENDAR_MONTH' });
  await spend(api, account.id, { amount: 600, date: istToday() });
  return { account, bucket, rule, milestone };
}

test.describe('Reward trackers (@api)', () => {
  test('POST /rewards/trackers answers a rule, a milestone, a cap and a total in the order asked', async ({ request }) => {
    const { api } = await newUser(request, 'rt-ok');
    const { account, bucket, rule, milestone } = await seedTrackers(api);
    // Lower priority than the tracked rule (10), so the tracked rule keeps the transaction.
    const second = await createRewardRule(api, account.id, { name: 'Tracker second rule', priority: 5, percentRate: 2 });

    const res = await api.POST(PATH, {
      body: {
        ruleIds: [second.id, rule.id],
        milestoneIds: [milestone.id],
        capBucketIds: [bucket.id],
        totals: [{ period: 'this_month' }, { period: 'this_month', accountId: account.id }],
      },
    });
    expectStatus(res, 200);
    const body = res.data!;
    expect(body.asOf).toBe(istToday());

    expect(body.rules.map((r) => r.id)).toEqual([second.id, rule.id]);
    const r = body.rules[1];
    expect(r).toMatchObject({ status: 'OK', name: 'Tracker rule', accountId: account.id, unit: 'RUPEES' });
    expect(r.spend).toBe(600);
    expect(r.earned).toBe(6);
    expect(r.windowStart! <= istToday() && istToday() <= r.windowEnd!).toBe(true);
    expect(r.daysLeft).toBeGreaterThanOrEqual(0);
    expect(r.cap).toMatchObject({ cap: 500, unit: 'RUPEES', bucketId: bucket.id, sharedRuleCount: 1 });
    expect(r.cap!.usage).toHaveLength(1);
    expect(r.cap!.usage[0]).toMatchObject({ used: 6, remaining: 494 });
    expect(body.rules[0].cap ?? null).toBeNull();

    expect(body.milestones).toHaveLength(1);
    expect(body.milestones[0]).toMatchObject({ id: milestone.id, status: 'OK', name: 'Tracker milestone', basis: 'SPEND', threshold: 10000, progress: 600, remaining: 9400, achieved: false });

    expect(body.caps).toHaveLength(1);
    expect(body.caps[0]).toMatchObject({ id: bucket.id, status: 'OK', name: 'Tracker cap', unit: 'RUPEES', cap: 500 });
    expect(body.caps[0].ruleNames).toEqual(['Tracker rule']);
    expect(body.caps[0].usage![0]).toMatchObject({ used: 6, remaining: 494 });

    expect(body.totals.map((t) => t.period)).toEqual(['this_month', 'this_month']);
    expect(body.totals[0].status).toBe('OK');
    expect(body.totals[0].cards.map((c) => c.accountId)).toContain(account.id);
    expect(body.totals[1].accountId).toBe(account.id);
    expect(body.totals[1].valueInr).toBeGreaterThan(0);
  });

  test('a random id and another user’s id both come back GONE with nothing else', async ({ request }) => {
    const a = await newUser(request, 'rt-owner');
    const b = await newUser(request, 'rt-other');
    const { account, bucket, rule, milestone } = await seedTrackers(a.api);
    const stranger = randomUUID();

    const res = await b.api.POST(PATH, {
      body: {
        ruleIds: [rule.id, stranger],
        milestoneIds: [milestone.id, stranger],
        capBucketIds: [bucket.id, stranger],
        totals: [{ period: 'this_month', accountId: account.id }],
      },
    });
    expectStatus(res, 200);
    for (const list of [res.data!.rules, res.data!.milestones, res.data!.caps]) {
      expect(list.map((t) => t.status)).toEqual(['GONE', 'GONE']);
      // The server serialises the unset fields as null.
      for (const t of list) expect(t).toMatchObject({ id: t.id, status: 'GONE', name: null, accountId: null });
    }
    expect(res.data!.rules.map((t) => t.id)).toEqual([rule.id, stranger]);
    // A total echoes the card id it was asked about, but nothing of the other user's card.
    expect(res.data!.totals[0]).toMatchObject({ status: 'GONE', accountId: account.id, accountName: null, valueInr: null, from: null, to: null });
    expect(res.data!.totals[0].cards).toEqual([]);
  });

  test('more than 50 items in total is refused, 50 is fine, and a session is required', async ({ request }) => {
    const { api } = await newUser(request, 'rt-limit');
    const ids = (n: number) => Array.from({ length: n }, () => randomUUID());

    const tooMany = await api.POST(PATH, { body: { ruleIds: ids(30), milestoneIds: ids(21) } });
    expect(tooMany.response.status).toBe(400);
    expect(tooMany.error?.code).toBe('VALIDATION_ERROR');

    const exactly = await api.POST(PATH, { body: { ruleIds: ids(30), milestoneIds: ids(20) } });
    expectStatus(exactly, 200);
    expect(exactly.data!.rules).toHaveLength(30);
    expect(exactly.data!.milestones).toHaveLength(20);

    await expectUnauthenticated('POST', PATH, { ruleIds: [] });
  });

  test('GET rules, milestones and caps without an account id list every card’s objects, each with its accountId', async ({ request }) => {
    const { api } = await newUser(request, 'rt-list-all');
    const a = await seedTrackers(api);
    const second = await createRewardCard(api, { name: 'Tracker Card Two' });
    const bucketTwo = await createBucket(api, second.account.id, { name: 'Tracker cap two' });
    const ruleTwo = await createRewardRule(api, second.account.id, { name: 'Tracker rule two', capBucketId: bucketTwo.id });
    const milestoneTwo = await createMilestone(api, second.account.id, { name: 'Tracker milestone two' });

    const rules = await api.GET('/api/v1/reward-rules', { params: { query: {} } });
    const milestones = await api.GET('/api/v1/reward-milestones', { params: { query: {} } });
    const caps = await api.GET('/api/v1/reward-cap-buckets', { params: { query: {} } });
    for (const res of [rules, milestones, caps]) expectStatus(res, 200);

    const owned = (list: Array<{ id: string; accountId: string }>) => Object.fromEntries(list.map((x) => [x.id, x.accountId]));
    expect(owned(rules.data!)).toMatchObject({ [a.rule.id]: a.account.id, [ruleTwo.id]: second.account.id });
    expect(owned(milestones.data!)).toMatchObject({ [a.milestone.id]: a.account.id, [milestoneTwo.id]: second.account.id });
    expect(owned(caps.data!)).toMatchObject({ [a.bucket.id]: a.account.id, [bucketTwo.id]: second.account.id });
  });

  test('the built-in catalog carries the four tracker widgets with their params', async ({ request }) => {
    const { api } = await newUser(request, 'rt-catalog');
    const byKey = await builtinCatalog(api);
    for (const key of ['rule_tracker', 'milestone_tracker', 'cap_tracker', 'rewards_total']) {
      expect(byKey[key], key).toMatchObject({ kind: 'component', category: 'cards_rewards', minW: 25 });
    }
    expect(byKey.rule_tracker.params).toEqual([expect.objectContaining({ name: 'ruleId', type: 'uuid', ref: 'reward_rule', required: true })]);
    expect(byKey.milestone_tracker.params).toEqual([expect.objectContaining({ name: 'milestoneId', type: 'uuid', ref: 'reward_milestone', required: true })]);
    expect(byKey.cap_tracker.params).toEqual([expect.objectContaining({ name: 'capBucketId', type: 'uuid', ref: 'reward_cap_bucket', required: true })]);
    expect(byKey.rewards_total.params).toEqual([
      expect.objectContaining({ name: 'period', type: 'enum', required: false, defaultValue: 'current_fy', options: ['this_month', 'previous_month', 'current_fy', 'prev_fy', 'last_12_months'] }),
      expect.objectContaining({ name: 'accountId', type: 'uuid', ref: 'credit_card', required: false }),
    ]);
  });
});
