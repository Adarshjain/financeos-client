import { randomUUID } from 'node:crypto';

import type { ApiClient } from '../fixtures/api';
import { expectStatus } from '../fixtures/api';
import { istToday } from '../fixtures/dates';
import type { Row } from '../fixtures/gen/statements';
import { expected, genCardPdf } from '../fixtures/gen/statements';
import { createCreditCard } from '../fixtures/seed/accounts';
import { ingestCardStatement } from '../fixtures/seed/nav';
import { getStatement, uploadAndIngest } from '../fixtures/seed/statements';
import { expectUnauthenticated, newUser } from '../fixtures/tenancy';
import { expect, test } from '../fixtures/test';

/**
 * Data behind the statements page: the extra bill digest fields, closed cards that still owe, and the
 * spend summary over a set of statements. Each test makes its own user so lists start empty.
 */

interface CardStatementInput {
  periodStart: string;
  periodEnd: string;
  previousBalance?: number;
  rows: Row[];
}

/** Ingests one generated card statement and returns the spec it was built from. */
async function ingestPeriod(api: ApiClient, cardId: string, last4: string, input: CardStatementInput) {
  const spec = {
    issuer: 'HDFC Bank',
    cardLast4: last4,
    statementDate: input.periodEnd,
    periodStart: input.periodStart,
    periodEnd: input.periodEnd,
    previousBalance: input.previousBalance ?? 0,
    paymentsReceived: 0,
    financeCharges: 0,
    creditLimit: 100000,
    rows: input.rows,
  };
  const pdf = await genCardPdf(spec);
  const { result } = await uploadAndIngest(api, cardId, [{ filename: `card-${last4}-${input.periodEnd}.pdf`, buffer: pdf }]);
  expect(result, 'ingest produced a result').not.toBeNull();
  return spec;
}

async function latestBill(api: ApiClient, cardId: string) {
  const res = await api.GET('/api/v1/bills', { params: { query: { accountId: cardId } } });
  expectStatus(res, 200);
  const bill = res.data!.find((b) => b.statementId);
  expect(bill, 'the card has a bill').toBeTruthy();
  return bill!;
}

async function spendSummary(api: ApiClient, statementIds?: string[], top?: number) {
  return api.GET('/api/v1/bills/spend-summary', { params: { query: { statementIds, top } } });
}

async function closeCard(api: ApiClient, id: string) {
  expectStatus(await api.POST('/api/v1/accounts/{id}/close', { params: { path: { id } }, body: { closedOn: istToday(-1) } }), 200);
}

const sumDebits = (rows: Row[]) => rows.reduce((s, r) => s + (r.debit ?? 0), 0);

/** Seven distinct debits and one credit; the credit must never be counted as spend. */
const SPEND_ROWS: Row[] = [
  { date: istToday(-28), description: 'ALPHA STORE ONLINE', debit: 4500 },
  { date: istToday(-26), description: 'BRAVO CAFE', debit: 1500 },
  { date: istToday(-24), description: 'CHARLIE FUEL STATION', debit: 900 },
  { date: istToday(-22), description: 'DELTA BOOKS', debit: 250 },
  { date: istToday(-20), description: 'ECHO ELECTRONICS', debit: 3200 },
  { date: istToday(-18), description: 'FOXTROT PHARMACY', debit: 700 },
  { date: istToday(-16), description: 'GOLF TRAVEL DESK', debit: 2100 },
  { date: istToday(-14), description: 'HOTEL MERCHANT REFUND', credit: 400 },
];
const SPEND_DEBITS = SPEND_ROWS.filter((r) => r.debit);

test.describe('Bills API: digest comparison fields (@api)', () => {
  test('a card with two consecutive statements carries the earlier one as previous*, and its own previous balance', async ({ request }) => {
    const { api } = await newUser(request, 'bills-digest-prev');
    const card = await createCreditCard(api, { name: 'Digest Card', last4: '8601' });

    const first = await ingestPeriod(api, card.id, '8601', {
      periodStart: istToday(-62),
      periodEnd: istToday(-33),
      rows: [
        { date: istToday(-50), description: 'ALPHA STORE ONLINE', debit: 3000 },
        { date: istToday(-40), description: 'BRAVO CAFE', debit: 1000 },
      ],
    });
    const firstDue = expected(first).totalDue!;
    const firstStatementId = (await latestBill(api, card.id)).statementId!;
    const second = await ingestPeriod(api, card.id, '8601', {
      periodStart: istToday(-32),
      periodEnd: istToday(-3),
      previousBalance: firstDue,
      rows: [
        { date: istToday(-20), description: 'CHARLIE FUEL STATION', debit: 2000 },
        { date: istToday(-10), description: 'DELTA BOOKS', debit: 500 },
      ],
    });

    const bill = await latestBill(api, card.id);
    const digest = bill.digest!;
    expect(digest.previousPeriodEnd).toBe(istToday(-33));
    // The purchases totals are whatever each statement itself carries (null when its summary line was not read),
    // so this holds whether or not the parser reads the Total Purchases line.
    const firstOwn = await getStatement(api, firstStatementId);
    expect(digest.previousTotalPurchases ?? null, 'previous purchases are the earlier statement’s own total').toEqual(firstOwn.cardDetails?.totalPurchases ?? null);
    expect(Number(digest.previousTotalAmountDue)).toBeCloseTo(firstDue, 2);
    expect(Number(digest.previousBalance), 'the second statement prints the first one as its previous balance').toBeCloseTo(second.previousBalance, 2);
    const secondOwn = await getStatement(api, bill.statementId!);
    expect(digest.totalPurchases ?? null, 'purchases are the statement’s own total').toEqual(secondOwn.cardDetails?.totalPurchases ?? null);
  });

  test('a card with one statement has no previous* fields', async ({ request }) => {
    const { api } = await newUser(request, 'bills-digest-single');
    const card = await createCreditCard(api, { name: 'Single Digest Card', last4: '8602' });
    await ingestCardStatement(api, card.id, '8602');

    const digest = (await latestBill(api, card.id)).digest!;
    expect(digest.previousPeriodEnd ?? null).toBeNull();
    expect(digest.previousTotalPurchases ?? null).toBeNull();
    expect(digest.previousTotalAmountDue ?? null).toBeNull();
  });

  test('cards in one shared limit pool report the same sharedLimitKey; a card with its own limit reports none', async ({ request }) => {
    const { api } = await newUser(request, 'bills-digest-pool');
    const a = await createCreditCard(api, { name: 'Pool Card A', last4: '8603', creditLimit: null, limitPool: { name: 'Shared pool', creditLimit: 500000 } });
    const b = await createCreditCard(api, { name: 'Pool Card B', last4: '8604', creditLimit: 100000, limitPool: { id: a.limitPool!.id } });
    const solo = await createCreditCard(api, { name: 'Solo Card', last4: '8605' });
    await ingestCardStatement(api, a.id, '8603');
    await ingestCardStatement(api, b.id, '8604');
    await ingestCardStatement(api, solo.id, '8605');

    const keyA = (await latestBill(api, a.id)).digest!.sharedLimitKey;
    const keyB = (await latestBill(api, b.id)).digest!.sharedLimitKey;
    expect(keyA, 'a pooled card has a key').toBeTruthy();
    expect(keyB).toBe(keyA);
    expect((await latestBill(api, solo.id)).digest!.sharedLimitKey ?? null).toBeNull();
  });
});

test.describe('Bills API: includeClosedUnpaid (@api)', () => {
  test('a closed card with an unpaid bill is listed only when asked, as a plain bill with no unbilled spend', async ({ request }) => {
    const { api } = await newUser(request, 'bills-closed-unpaid');
    const open = await createCreditCard(api, { name: 'Still Open Card', last4: '8611' });
    const closed = await createCreditCard(api, { name: 'Closed Owing Card', last4: '8612' });
    await ingestCardStatement(api, open.id, '8611');
    const closedBill = await ingestCardStatement(api, closed.id, '8612');
    await closeCard(api, closed.id);

    const byDefault = await api.GET('/api/v1/bills');
    expectStatus(byDefault, 200);
    expect(byDefault.data!.map((b) => b.accountId)).toEqual([open.id]);

    const withFlag = await api.GET('/api/v1/bills', { params: { query: { includeClosedUnpaid: true } } });
    expectStatus(withFlag, 200);
    expect(withFlag.data!.map((b) => b.accountId).sort()).toEqual([open.id, closed.id].sort());
    const row = withFlag.data!.find((b) => b.accountId === closed.id)!;
    expect(row.statementId).toBe(closedBill.statementId);
    expect(['OPEN', 'PARTIAL', 'OVERDUE']).toContain(row.status);
    expect(row.accountClosedOn).toBe(istToday(-1));
    expect(row.unbilledAmount ?? null).toBeNull();
    expect(row.nextStatementExpectedOn ?? null).toBeNull();
  });

  test('once the closed card’s bill is paid it is left out again, even with the flag', async ({ request }) => {
    const { api } = await newUser(request, 'bills-closed-paid');
    const closed = await createCreditCard(api, { name: 'Closed Paid Card', last4: '8613' });
    const bill = await ingestCardStatement(api, closed.id, '8613');
    await closeCard(api, closed.id);

    const before = await api.GET('/api/v1/bills', { params: { query: { includeClosedUnpaid: true } } });
    expect(before.data!.map((b) => b.accountId)).toEqual([closed.id]);

    expectStatus(await api.POST('/api/v1/bills/{statementId}/mark-paid', { params: { path: { statementId: bill.statementId! } }, body: {} }), 200);
    const after = await api.GET('/api/v1/bills', { params: { query: { includeClosedUnpaid: true } } });
    expectStatus(after, 200);
    expect(after.data).toEqual([]);
  });

  test('an open card’s bill is the same with and without the flag, and has no closed date', async ({ request }) => {
    const { api } = await newUser(request, 'bills-closed-open-same');
    const open = await createCreditCard(api, { name: 'Open Same Card', last4: '8614' });
    await ingestCardStatement(api, open.id, '8614');

    const plain = await api.GET('/api/v1/bills');
    const flagged = await api.GET('/api/v1/bills', { params: { query: { includeClosedUnpaid: true } } });
    expectStatus(plain, 200);
    expectStatus(flagged, 200);
    expect(flagged.data).toEqual(plain.data);
    expect(plain.data![0].accountClosedOn ?? null).toBeNull();
  });

  test('with an accountId the flag changes nothing, for a closed card too', async ({ request }) => {
    const { api } = await newUser(request, 'bills-closed-account');
    const closed = await createCreditCard(api, { name: 'Closed Filtered Card', last4: '8615' });
    await ingestCardStatement(api, closed.id, '8615');
    await closeCard(api, closed.id);

    const plain = await api.GET('/api/v1/bills', { params: { query: { accountId: closed.id } } });
    const flagged = await api.GET('/api/v1/bills', { params: { query: { accountId: closed.id, includeClosedUnpaid: true } } });
    expectStatus(plain, 200);
    expectStatus(flagged, 200);
    expect(flagged.data).toEqual(plain.data);
  });
});

test.describe('Bills API: spend summary (@api)', () => {
  test('totals the counted debits of a statement, ignores credits, and splits them into categories that add up', async ({ request }) => {
    const { api } = await newUser(request, 'spend-totals');
    const card = await createCreditCard(api, { name: 'Spend Card', last4: '8621' });
    await ingestCardStatement(api, card.id, '8621', SPEND_ROWS);
    const bill = await latestBill(api, card.id);

    const res = await spendSummary(api, [bill.statementId!]);
    expectStatus(res, 200);
    const summary = res.data!;
    expect(summary.totalSpend).toBeCloseTo(sumDebits(SPEND_ROWS), 2);
    expect(summary.transactionCount).toBe(SPEND_DEBITS.length);

    expect(summary.categories.reduce((s, c) => s + c.total, 0)).toBeCloseTo(summary.totalSpend, 2);
    expect(summary.categories.reduce((s, c) => s + c.transactionCount, 0)).toBe(summary.transactionCount);
    const totals = summary.categories.map((c) => c.total);
    expect(totals, 'largest category first').toEqual([...totals].sort((x, y) => y - x));
    for (const c of summary.categories.filter((x) => x.name === 'Uncategorised')) {
      expect(c.categoryKey ?? null, 'uncategorised rows are one entry without a key').toBeNull();
    }
    expect(summary.categories.filter((c) => c.name === 'Uncategorised').length).toBeLessThanOrEqual(1);
  });

  test('top limits the largest list in amount order, and defaults to five', async ({ request }) => {
    const { api } = await newUser(request, 'spend-top');
    const card = await createCreditCard(api, { name: 'Top Card', last4: '8622' });
    await ingestCardStatement(api, card.id, '8622', SPEND_ROWS);
    const ids = [(await latestBill(api, card.id)).statementId!];
    const ranked = SPEND_DEBITS.map((r) => ({ description: r.description, amount: r.debit! })).sort((a, b) => b.amount - a.amount);

    const two = await spendSummary(api, ids, 2);
    expectStatus(two, 200);
    expect(two.data!.largest.map((t) => t.description)).toEqual(ranked.slice(0, 2).map((t) => t.description));
    expect(two.data!.largest.map((t) => t.amount)).toEqual(ranked.slice(0, 2).map((t) => t.amount));
    expect(two.data!.largest[0]).toMatchObject({ accountId: card.id, accountName: 'Top Card' });
    expect(two.data!.totalSpend, 'top never changes the totals').toBeCloseTo(sumDebits(SPEND_ROWS), 2);

    const byDefault = await spendSummary(api, ids);
    expect(byDefault.data!.largest).toHaveLength(5);
    expect(byDefault.data!.largest.map((t) => t.description)).toEqual(ranked.slice(0, 5).map((t) => t.description));
  });

  test('statements of two cards passed together are summed', async ({ request }) => {
    const { api } = await newUser(request, 'spend-two-cards');
    const one = await createCreditCard(api, { name: 'Sum Card One', last4: '8623' });
    const two = await createCreditCard(api, { name: 'Sum Card Two', last4: '8624' });
    const rowsTwo: Row[] = [
      { date: istToday(-12), description: 'INDIA TRAVEL AGENCY', debit: 6000 },
      { date: istToday(-11), description: 'JULIET GROCERIES', debit: 800 },
    ];
    await ingestCardStatement(api, one.id, '8623', SPEND_ROWS);
    await ingestCardStatement(api, two.id, '8624', rowsTwo);
    const idOne = (await latestBill(api, one.id)).statementId!;
    const idTwo = (await latestBill(api, two.id)).statementId!;

    const res = await spendSummary(api, [idOne, idTwo], 1);
    expectStatus(res, 200);
    expect(res.data!.totalSpend).toBeCloseTo(sumDebits(SPEND_ROWS) + sumDebits(rowsTwo), 2);
    expect(res.data!.transactionCount).toBe(SPEND_DEBITS.length + rowsTwo.length);
    expect(res.data!.largest).toHaveLength(1);
    expect(res.data!.largest[0]).toMatchObject({ accountId: two.id, description: 'INDIA TRAVEL AGENCY', amount: 6000 });
  });

  test('largestByStatement has one entry per statement with only its own debits, amount first, at most top', async ({ request }) => {
    const { api } = await newUser(request, 'spend-by-statement');
    const one = await createCreditCard(api, { name: 'Split Card One', last4: '8631' });
    const two = await createCreditCard(api, { name: 'Split Card Two', last4: '8632' });
    const rowsTwo: Row[] = [
      { date: istToday(-12), description: 'INDIA TRAVEL AGENCY', debit: 6000 },
      { date: istToday(-11), description: 'JULIET GROCERIES', debit: 800 },
      { date: istToday(-10), description: 'KILO REFUND', credit: 300 },
    ];
    await ingestCardStatement(api, one.id, '8631', SPEND_ROWS);
    await ingestCardStatement(api, two.id, '8632', rowsTwo);
    const idOne = (await latestBill(api, one.id)).statementId!;
    const idTwo = (await latestBill(api, two.id)).statementId!;
    const rankedOne = SPEND_DEBITS.map((r) => ({ description: r.description, amount: r.debit! })).sort((a, b) => b.amount - a.amount);

    const res = await spendSummary(api, [idOne, idTwo], 3);
    expectStatus(res, 200);
    const by = res.data!.largestByStatement;
    expect(by.map((e) => e.statementId).sort()).toEqual([idOne, idTwo].sort());

    const entryOne = by.find((e) => e.statementId === idOne)!;
    expect(entryOne.transactions.map((t) => t.description)).toEqual(rankedOne.slice(0, 3).map((t) => t.description));
    expect(entryOne.transactions.map((t) => t.amount)).toEqual(rankedOne.slice(0, 3).map((t) => t.amount));
    expect(entryOne.transactions.every((t) => t.accountId === one.id)).toBe(true);

    const entryTwo = by.find((e) => e.statementId === idTwo)!;
    expect(entryTwo.transactions.map((t) => t.description)).toEqual(['INDIA TRAVEL AGENCY', 'JULIET GROCERIES']);
    expect(entryTwo.transactions.every((t) => t.accountId === two.id)).toBe(true);

    const byDefault = await spendSummary(api, [idOne, idTwo]);
    expect(byDefault.data!.largestByStatement.find((e) => e.statementId === idOne)!.transactions).toHaveLength(5);
  });

  test('an excluded debit drops out of the totals', async ({ request }) => {
    const { api } = await newUser(request, 'spend-excluded');
    const card = await createCreditCard(api, { name: 'Excluded Card', last4: '8625' });
    await ingestCardStatement(api, card.id, '8625', SPEND_ROWS);
    const statementId = (await latestBill(api, card.id)).statementId!;

    const line = (await getStatement(api, statementId)).lines.find((l) => l.description?.includes('ALPHA STORE'));
    expect(line, 'the statement lists the debit').toBeTruthy();
    expectStatus(
      await api.PUT('/api/v1/transactions/{id}', {
        params: { path: { id: line!.transactionId } },
        body: { date: line!.date, amount: line!.amount, isTransactionExcluded: true },
      }),
      200
    );

    const res = await spendSummary(api, [statementId]);
    expectStatus(res, 200);
    expect(res.data!.totalSpend).toBeCloseTo(sumDebits(SPEND_ROWS) - 4500, 2);
    expect(res.data!.transactionCount).toBe(SPEND_DEBITS.length - 1);
    expect(res.data!.largest.some((t) => t.transactionId === line!.transactionId)).toBe(false);
  });

  test('no statement ids gives an empty summary', async ({ request }) => {
    const { api } = await newUser(request, 'spend-empty');
    const empty = { totalSpend: 0, transactionCount: 0, categories: [], largest: [], largestByStatement: [] };

    const missing = await spendSummary(api);
    expectStatus(missing, 200);
    expect(missing.data).toEqual(empty);

    const unknown = await spendSummary(api, [randomUUID()]);
    expectStatus(unknown, 200);
    expect(unknown.data).toEqual(empty);
  });

  test('more than 50 ids, and a top outside 1 to 20, are validation errors', async ({ request }) => {
    const { api } = await newUser(request, 'spend-validation');
    const ids = Array.from({ length: 51 }, () => randomUUID());

    const tooMany = await spendSummary(api, ids);
    expectStatus(tooMany, 400);
    expect((tooMany.error as { code?: string } | undefined)?.code).toBe('VALIDATION_ERROR');
    expectStatus(await spendSummary(api, ids.slice(0, 50)), 200);

    for (const top of [0, 21]) {
      const res = await spendSummary(api, [randomUUID()], top);
      expectStatus(res, 400);
      expect((res.error as { code?: string } | undefined)?.code, `top=${top}`).toBe('VALIDATION_ERROR');
    }
    expectStatus(await spendSummary(api, [randomUUID()], 1), 200);
    expectStatus(await spendSummary(api, [randomUUID()], 20), 200);
  });

  test('another user’s statement contributes nothing, and the call needs a session', async ({ request }) => {
    const owner = await newUser(request, 'spend-owner');
    const other = await newUser(request, 'spend-other');
    const card = await createCreditCard(owner.api, { name: 'Private Spend Card', last4: '8626' });
    await ingestCardStatement(owner.api, card.id, '8626', SPEND_ROWS);
    const statementId = (await latestBill(owner.api, card.id)).statementId!;

    const mine = await spendSummary(owner.api, [statementId]);
    expect(mine.data!.transactionCount).toBe(SPEND_DEBITS.length);

    const theirs = await spendSummary(other.api, [statementId]);
    expectStatus(theirs, 200);
    expect(theirs.data).toEqual({ totalSpend: 0, transactionCount: 0, categories: [], largest: [], largestByStatement: [] });

    await expectUnauthenticated('GET', `/api/v1/bills/spend-summary?statementIds=${statementId}`);
  });
});
