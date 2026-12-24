import { describe, expect, it } from 'vitest';

import { bill, spendSummary } from './statementsFixtures';
import {
  buildSummary,
  canMarkPaid,
  dateTileParts,
  detailsInitial,
  dueLine,
  hasSpend,
  nextDueCaption,
  purchasesChange,
  purchasesChangeText,
  sortBills,
  spendChartData,
  spendStatementIds,
  statementLabel,
  statusWord,
} from './statementsModel';

const names = (bills: ReturnType<typeof sortBills>) => bills.map((b) => b.accountName);

describe('sortBills', () => {
  it('orders overdue, open and partly paid, due unknown, awaiting, paid, no due', () => {
    const sorted = sortBills([
      bill({ accountName: 'NoDue', status: 'NO_DUE' }),
      bill({ accountName: 'Paid', status: 'PAID' }),
      bill({ accountName: 'Awaiting', status: 'AWAITING_STATEMENT', statementId: null }),
      bill({ accountName: 'Unknown', status: 'DUE_UNKNOWN' }),
      bill({ accountName: 'Partial', status: 'PARTIAL', paymentDueDate: '2026-11-05' }),
      bill({ accountName: 'Open', status: 'OPEN', paymentDueDate: '2026-11-03' }),
      bill({ accountName: 'Overdue', status: 'OVERDUE', paymentDueDate: '2026-10-20' }),
    ]);
    expect(names(sorted)).toEqual(['Overdue', 'Open', 'Partial', 'Unknown', 'Awaiting', 'Paid', 'NoDue']);
  });

  it('puts the oldest overdue first', () => {
    const sorted = sortBills([
      bill({ accountName: 'B', status: 'OVERDUE', paymentDueDate: '2026-10-25' }),
      bill({ accountName: 'A', status: 'OVERDUE', paymentDueDate: '2026-10-05' }),
    ]);
    expect(names(sorted)).toEqual(['A', 'B']);
  });

  it('mixes open and partly paid by due date, with no date last', () => {
    const sorted = sortBills([
      bill({ accountName: 'Undated', status: 'OPEN' }),
      bill({ accountName: 'Later', status: 'OPEN', paymentDueDate: '2026-12-01' }),
      bill({ accountName: 'Sooner', status: 'PARTIAL', paymentDueDate: '2026-11-01' }),
    ]);
    expect(names(sorted)).toEqual(['Sooner', 'Later', 'Undated']);
  });

  it('breaks date ties and same-group ties by card name', () => {
    const sorted = sortBills([
      bill({ accountName: 'Zed', status: 'OPEN', paymentDueDate: '2026-11-01' }),
      bill({ accountName: 'Amber', status: 'OPEN', paymentDueDate: '2026-11-01' }),
      bill({ accountName: 'Yak', status: 'PAID', paymentDueDate: '2026-10-01' }),
      bill({ accountName: 'Bee', status: 'PAID', paymentDueDate: '2026-12-01' }),
    ]);
    expect(names(sorted)).toEqual(['Amber', 'Zed', 'Bee', 'Yak']);
  });

  it('does not change the input array', () => {
    const input = [bill({ accountName: 'B', status: 'PAID' }), bill({ accountName: 'A', status: 'OVERDUE' })];
    sortBills(input);
    expect(names(input)).toEqual(['B', 'A']);
  });
});

describe('buildSummary sums', () => {
  const bills = [
    bill({ status: 'OVERDUE', remainingAmount: 1000, totalAmountDue: 1000, paidAmount: 0, minimumAmountDue: 100 }),
    bill({ status: 'PARTIAL', remainingAmount: 500, totalAmountDue: 800, paidAmount: 300, minimumAmountDue: 50 }),
    bill({ status: 'OPEN', remainingAmount: 200, totalAmountDue: 200, minimumAmountDue: 20 }),
    bill({ status: 'PAID', remainingAmount: 0, totalAmountDue: 400, paidAmount: 400, minimumAmountDue: 40 }),
    bill({ status: 'NO_DUE', totalAmountDue: 0 }),
    bill({ status: 'DUE_UNKNOWN', remainingAmount: 9999, minimumAmountDue: 999 }),
    bill({ status: 'AWAITING_STATEMENT', statementId: null, totalAmountDue: 700, remainingAmount: 700 }),
  ];

  it('still to pay and minimum due count only open, partly paid and overdue', () => {
    const s = buildSummary(bills);
    expect(s.stillToPay).toBe(1700);
    expect(s.minimumDue).toBe(170);
  });

  it('billed adds positive totals of bills with a statement', () => {
    expect(buildSummary(bills).billed).toBe(2400);
  });

  it('paid adds every paid amount', () => {
    expect(buildSummary(bills).paid).toBe(700);
  });

  it('treats missing amounts as zero and an empty list as zeros', () => {
    const s = buildSummary([bill({ status: 'OPEN' })]);
    expect(s).toMatchObject({ stillToPay: 0, billed: 0, paid: 0, minimumDue: 0 });
    expect(buildSummary([]).stillToPay).toBe(0);
  });

  it('counts overdue and due-unknown bills', () => {
    const s = buildSummary(bills);
    expect(s.overdueCount).toBe(1);
    expect(s.dueUnknownCount).toBe(1);
  });
});

describe('buildSummary spend figures', () => {
  it('sums statement purchases and unbilled amounts over every bill', () => {
    const s = buildSummary([
      bill({ digest: { totalPurchases: 1200 }, unbilledAmount: 100 }),
      bill({ digest: { totalPurchases: 300 }, unbilledAmount: 50 }),
      bill({ status: 'AWAITING_STATEMENT', statementId: null, unbilledAmount: 25 }),
    ]);
    expect(s.spentOnStatements).toBe(1500);
    expect(s.spentSince).toBe(175);
  });

  it('is absent when no bill reports the figure, present at zero when one reports zero', () => {
    expect(buildSummary([bill()]).spentOnStatements).toBeNull();
    expect(buildSummary([bill()]).spentSince).toBeNull();
    const s = buildSummary([bill({ digest: { totalPurchases: 0 }, unbilledAmount: 0 })]);
    expect(s.spentOnStatements).toBe(0);
    expect(s.spentSince).toBe(0);
  });

  it('shows interest and fees only above zero', () => {
    expect(buildSummary([bill({ digest: { financeCharges: 100, feesAndCharges: 50 } })]).interestAndFees).toBe(150);
    expect(buildSummary([bill({ digest: { financeCharges: 0, feesAndCharges: 0 } })]).interestAndFees).toBeNull();
    expect(buildSummary([bill()]).interestAndFees).toBeNull();
  });
});

describe('buildSummary next due', () => {
  it('picks the nearest due date among open and partly paid, with the card and days left', () => {
    const s = buildSummary([
      bill({ accountName: 'Later', status: 'OPEN', paymentDueDate: '2026-11-20', daysUntilDue: 20 }),
      bill({ accountName: 'Sooner', status: 'PARTIAL', paymentDueDate: '2026-11-05', daysUntilDue: 5 }),
    ]);
    expect(s.nextDue).toEqual({ date: '2026-11-05', cardName: 'Sooner', daysLeft: 5 });
  });

  it('ignores overdue, paid, undated and other statuses', () => {
    const s = buildSummary([
      bill({ status: 'OVERDUE', paymentDueDate: '2026-10-01', daysUntilDue: -5 }),
      bill({ status: 'PAID', paymentDueDate: '2026-11-01' }),
      bill({ status: 'DUE_UNKNOWN', paymentDueDate: '2026-11-01' }),
      bill({ status: 'OPEN' }),
    ]);
    expect(s.nextDue).toBeNull();
  });

  it('breaks a date tie by card name and keeps unknown days as null', () => {
    const s = buildSummary([
      bill({ accountName: 'Zed', status: 'OPEN', paymentDueDate: '2026-11-05' }),
      bill({ accountName: 'Amber', status: 'OPEN', paymentDueDate: '2026-11-05' }),
    ]);
    expect(s.nextDue).toEqual({ date: '2026-11-05', cardName: 'Amber', daysLeft: null });
  });

  it('is absent for an empty list', () => {
    expect(buildSummary([]).nextDue).toBeNull();
  });
});

describe('buildSummary utilisation', () => {
  const card = (accountId: string, creditLimit: number | null, utilizationPct: number | null, sharedLimitKey?: string) =>
    bill({ accountId, digest: { creditLimit, utilizationPct, sharedLimitKey } });

  it('counts cards that share a limit once', () => {
    const s = buildSummary([card('a', 100000, 40, 'pool'), card('b', 100000, 40, 'pool')]);
    expect(s.utilisation).toEqual({ pct: 40, used: 40000, limit: 100000 });
  });

  it('counts cards without a shared key separately', () => {
    const s = buildSummary([card('a', 100000, 50), card('b', 50000, 20)]);
    expect(s.utilisation?.limit).toBe(150000);
    expect(s.utilisation?.used).toBe(60000);
    expect(s.utilisation?.pct).toBeCloseTo(40);
  });

  it('adds a shared group and a lone card', () => {
    const s = buildSummary([card('a', 100000, 10, 'pool'), card('b', 100000, 10, 'pool'), card('c', 100000, 30)]);
    expect(s.utilisation).toEqual({ pct: 20, used: 40000, limit: 200000 });
  });

  it('takes a group from a member that has both figures', () => {
    const s = buildSummary([card('a', null, null, 'pool'), card('b', 100000, 25, 'pool')]);
    expect(s.utilisation).toEqual({ pct: 25, used: 25000, limit: 100000 });
  });

  it('skips a group with a missing limit or percentage', () => {
    const s = buildSummary([card('a', null, 30), card('b', 80000, null), card('c', 100000, 50)]);
    expect(s.utilisation).toEqual({ pct: 50, used: 50000, limit: 100000 });
  });

  it('is absent with no digest, no groups or a zero limit', () => {
    expect(buildSummary([bill()]).utilisation).toBeNull();
    expect(buildSummary([card('a', null, null)]).utilisation).toBeNull();
    expect(buildSummary([card('a', 0, 0)]).utilisation).toBeNull();
    expect(buildSummary([]).utilisation).toBeNull();
  });
});

describe('spendStatementIds', () => {
  it('sorts, de-duplicates and leaves out bills with no statement', () => {
    const ids = spendStatementIds([
      bill({ statementId: 'b' }),
      bill({ statementId: 'a' }),
      bill({ statementId: 'b' }),
      bill({ statementId: null, status: 'AWAITING_STATEMENT' }),
      bill({ statementId: undefined }),
    ]);
    expect(ids).toEqual(['a', 'b']);
  });

  it('keeps only the first 50 ids, in sorted order', () => {
    const many = Array.from({ length: 60 }, (_, i) => bill({ statementId: `s${String(i).padStart(2, '0')}` }));
    const ids = spendStatementIds(many.reverse());
    expect(ids).toHaveLength(50);
    expect(ids[0]).toBe('s00');
    expect(ids[49]).toBe('s49');
  });

  it('is empty for no bills', () => {
    expect(spendStatementIds([])).toEqual([]);
  });
});

describe('hasSpend', () => {
  it('is true only with debits', () => {
    expect(hasSpend(spendSummary())).toBe(true);
    expect(hasSpend(spendSummary({ transactionCount: 0 }))).toBe(false);
    expect(hasSpend(undefined)).toBe(false);
    expect(hasSpend(null)).toBe(false);
  });
});

describe('spendChartData', () => {
  it('has one row per category with the total, count and the whole spend as the total', () => {
    const data = spendChartData(spendSummary());
    expect(data.categories).toEqual(['Food', 'Uncategorised']);
    expect(data.series[0].data).toEqual([2000, 1000]);
    expect(data.breakdown?.total).toBe(3000);
    expect(data.breakdown?.rows.map((r) => r.count)).toEqual([2, 1]);
    expect(data.breakdown?.rows.map((r) => r.avg)).toEqual([1000, 1000]);
  });

  it('has no average for a category without transactions', () => {
    const data = spendChartData(spendSummary({ categories: [{ name: 'Empty', total: 0, transactionCount: 0 }] }));
    expect(data.breakdown?.rows[0].avg).toBeNull();
  });
});

describe('purchasesChange', () => {
  it('reports more, less and equal against the previous statement', () => {
    expect(purchasesChange({ totalPurchases: 5000, previousTotalPurchases: 3000, previousPeriodEnd: '2026-09-04' })).toEqual({
      direction: 'more',
      amount: 2000,
      previousPeriodEnd: '2026-09-04',
    });
    expect(purchasesChange({ totalPurchases: 1000, previousTotalPurchases: 3000 })).toEqual({
      direction: 'less',
      amount: 2000,
      previousPeriodEnd: null,
    });
    expect(purchasesChange({ totalPurchases: 3000, previousTotalPurchases: 3000 })?.direction).toBe('same');
  });

  it('is absent unless both purchases are known', () => {
    expect(purchasesChange(undefined)).toBeNull();
    expect(purchasesChange({ totalPurchases: 3000 })).toBeNull();
    expect(purchasesChange({ previousTotalPurchases: 3000 })).toBeNull();
  });

  it('words the change with exact amounts and the previous statement date', () => {
    expect(purchasesChangeText({ direction: 'more', amount: 2000, previousPeriodEnd: '2026-09-04' })).toBe(
      '₹2,000.00 more than the 4 Sep 26 statement',
    );
    expect(purchasesChangeText({ direction: 'less', amount: 1250.5, previousPeriodEnd: null })).toBe(
      '₹1,250.50 less than the previous statement',
    );
    expect(purchasesChangeText({ direction: 'same', amount: 0, previousPeriodEnd: '2026-09-04' })).toBe(
      'Same as the 4 Sep 26 statement',
    );
  });
});

describe('canMarkPaid', () => {
  it.each(['OPEN', 'PARTIAL', 'OVERDUE', 'DUE_UNKNOWN'] as const)('is true for %s with a statement', (status) => {
    expect(canMarkPaid({ status, statementId: 'st-1' })).toBe(true);
  });

  it.each(['PAID', 'NO_DUE', 'AWAITING_STATEMENT'] as const)('is false for %s', (status) => {
    expect(canMarkPaid({ status, statementId: 'st-1' })).toBe(false);
  });

  it('is false without a statement', () => {
    expect(canMarkPaid({ status: 'OPEN', statementId: null })).toBe(false);
    expect(canMarkPaid({ status: 'OPEN' })).toBe(false);
  });
});

describe('dueLine', () => {
  it('words the days left', () => {
    expect(dueLine({ status: 'OPEN', daysUntilDue: 5 }, null)).toBe('Due in 5 days');
    expect(dueLine({ status: 'PARTIAL', daysUntilDue: 1 }, null)).toBe('Due in 1 day');
    expect(dueLine({ status: 'OPEN', daysUntilDue: 0 }, null)).toBe('Due today');
    expect(dueLine({ status: 'OPEN', daysUntilDue: null }, null)).toBeNull();
  });

  it('words overdue days, at least one', () => {
    expect(dueLine({ status: 'OVERDUE', daysUntilDue: -4 }, null)).toBe('Overdue by 4 days');
    expect(dueLine({ status: 'OVERDUE', daysUntilDue: -1 }, null)).toBe('Overdue by 1 day');
    expect(dueLine({ status: 'OVERDUE', daysUntilDue: null }, null)).toBe('Overdue by 1 day');
  });

  it('words the paid date, and says nothing for other statuses', () => {
    expect(dueLine({ status: 'PAID' }, '2026-10-12')).toBe('Paid on 12 Oct 26');
    expect(dueLine({ status: 'PAID' }, null)).toBeNull();
    expect(dueLine({ status: 'DUE_UNKNOWN', daysUntilDue: 3 }, null)).toBeNull();
    expect(dueLine({ status: 'NO_DUE' }, null)).toBeNull();
  });
});

describe('small helpers', () => {
  it('splits a date for the tile', () => {
    expect(dateTileParts('2026-11-05')).toEqual({ day: 5, monthLabel: 'NOV' });
  });

  it('captions the next due card', () => {
    expect(nextDueCaption({ date: 'x', cardName: 'A', daysLeft: 5 })).toBe('A · in 5 days');
    expect(nextDueCaption({ date: 'x', cardName: 'A', daysLeft: 1 })).toBe('A · in 1 day');
    expect(nextDueCaption({ date: 'x', cardName: 'A', daysLeft: 0 })).toBe('A · due today');
    expect(nextDueCaption({ date: 'x', cardName: 'A', daysLeft: null })).toBe('A');
  });

  it('labels a statement for the dialog', () => {
    expect(statementLabel({ periodEnd: '2026-10-04' })).toBe('Statement · 4 Oct 26');
    expect(statementLabel({})).toBe('Statement');
  });

  it('builds the dialog values from the bill, null for a missing one', () => {
    expect(
      detailsInitial(
        bill({ periodStart: '2026-09-05', periodEnd: '2026-10-04', paymentDueDate: '2026-10-24', totalAmountDue: 1000, minimumAmountDue: 100 }),
      ),
    ).toEqual({ periodStart: '2026-09-05', periodEnd: '2026-10-04', dueDate: '2026-10-24', totalDue: 1000, minimumDue: 100 });
    expect(detailsInitial(bill())).toEqual({ periodStart: null, periodEnd: null, dueDate: null, totalDue: null, minimumDue: null });
  });
});

describe('statusWord', () => {
  it('uses the app status labels with the page tones', () => {
    expect(statusWord('OVERDUE')).toEqual({ label: 'Overdue', tone: 'danger' });
    expect(statusWord('OPEN')).toEqual({ label: 'Due', tone: 'neutral' });
    expect(statusWord('PARTIAL')).toEqual({ label: 'Partly paid', tone: 'warning' });
    expect(statusWord('PAID')).toEqual({ label: 'Paid', tone: 'success' });
    expect(statusWord('NO_DUE')).toEqual({ label: 'Nothing due', tone: 'neutral' });
    expect(statusWord('DUE_UNKNOWN')).toEqual({ label: 'Due date missing', tone: 'warning' });
    expect(statusWord('AWAITING_STATEMENT')).toEqual({ label: 'Awaiting statement', tone: 'neutral' });
  });
});
