import { expectStatus, makeApi } from '../fixtures/api';
import { createUser } from '../fixtures/auth';
import { istNow } from '../fixtures/dates';
import { seedWrapped } from '../fixtures/seed/wrapped';
import { expect, test } from '../fixtures/test';

test.describe('Wrapped report API (@api)', () => {
  test('a year adds up, keeps to its own dates, and the latest year is the default', async ({ request }) => {
    const api = makeApi((await createUser(request, 'api-wrapped')).cookie);
    const { year, account } = await seedWrapped(api);

    const res = await api.GET('/api/v1/reports/wrapped', { params: { query: { year } } });
    expectStatus(res, 200);
    const data = res.data!;

    expect(data.year).toBe(year);
    expect(data.years).toEqual([year, year - 1]);
    expect(data.spend).toMatchObject({ total: 4400, count: 5, median: 700, average: 880, refunds: 250, net: 4150 });

    expect(data.months.map((m) => m.month)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(data.months[0]).toMatchObject({ amount: 1000, count: 1 });
    expect(data.months[5]).toMatchObject({ amount: 3000, count: 3 });
    expect(data.months[11]).toMatchObject({ amount: 400, count: 1 });

    expect(data.categories.map((c) => [c.key ?? null, c.amount, c.count])).toEqual([
      ['food', 3000, 2],
      ['shopping', 1100, 2],
      [null, 300, 1],
    ]);
    expect(data.biggestPayments[0]).toMatchObject({ amount: 2000, label: 'Zxqv Delta', accountName: account.name });
    expect(data.setAside.map((c) => [c.key, c.amount, c.count])).toEqual([['gifts', 900, 1]]);
    expect(data.selfTransfers).toEqual({ amount: 5000, count: 1 });
    expect(data.moneyIn.map((c) => [c.key, c.amount, c.count])).toEqual([['salary', 50000, 1]]);
    expect(data.moneyInTotal).toBe(50000);

    const latest = await api.GET('/api/v1/reports/wrapped');
    expectStatus(latest, 200);
    expect(latest.data!.year).toBe(year);

    const previous = await api.GET('/api/v1/reports/wrapped', { params: { query: { year: year - 1 } } });
    expectStatus(previous, 200);
    expect(previous.data!.spend).toMatchObject({ total: 600, count: 1 });
    expect(previous.data!.months[11]).toMatchObject({ amount: 600, count: 1 });
  });

  test('a year out of range is refused, and so is a visitor who is not signed in', async ({ request }) => {
    const api = makeApi((await createUser(request, 'api-wrapped-bad')).cookie);
    expectStatus(await api.GET('/api/v1/reports/wrapped', { params: { query: { year: 1800 } } }), 400);
    expectStatus(await makeApi().GET('/api/v1/reports/wrapped'), 401);
  });

  test('another user sees none of it', async ({ request }) => {
    const owner = makeApi((await createUser(request, 'api-wrapped-a')).cookie);
    const { year } = await seedWrapped(owner);
    const other = makeApi((await createUser(request, 'api-wrapped-b')).cookie);

    const res = await other.GET('/api/v1/reports/wrapped', { params: { query: { year } } });
    expectStatus(res, 200);
    expect(res.data!.years).toEqual([]);
    expect(res.data!.spend).toMatchObject({ total: 0, count: 0, refunds: 0, net: 0 });
    expect(res.data!.moneyInTotal).toBe(0);
    expect(res.data!.categories).toEqual([]);
    expect(res.data!.biggestPayments).toEqual([]);
    expect(res.data!.accounts).toEqual([]);

    const latest = await other.GET('/api/v1/reports/wrapped');
    expectStatus(latest, 200);
    expect(latest.data!.year).toBe(istNow().getUTCFullYear());
  });
});
