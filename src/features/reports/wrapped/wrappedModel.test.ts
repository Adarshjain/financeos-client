import { describe, expect, it } from 'vitest';

import { wrapped } from './wrapped.fixtures';
import {
  isEmptyYear,
  monthAmounts,
  parseWrappedUrl,
  paymentTitle,
  shareOfTotal,
  weekdayCounts,
  wrappedUrl,
  yearOptions,
} from './wrappedModel';

describe('parseWrappedUrl', () => {
  it('reads a year in range', () => {
    expect(parseWrappedUrl({ year: '2025' })).toEqual({ year: 2025 });
    expect(parseWrappedUrl({ year: ['1900', '2001'] })).toEqual({ year: 1900 });
    expect(parseWrappedUrl({ year: '2100' })).toEqual({ year: 2100 });
  });

  it('leaves out junk', () => {
    for (const year of [undefined, '', 'abc', '25', '20250', '2025.5', '1899', '2101', '-2025', ' 2025']) {
      expect(parseWrappedUrl({ year })).toEqual({});
    }
  });
});

describe('year address and choices', () => {
  it('puts the year in the address', () => {
    expect(wrappedUrl(2024)).toBe('/reports/wrapped?year=2024');
  });

  it('lists years newest first, with the shown one even when it has no data', () => {
    expect(yearOptions([2023, 2025], 2024).map((o) => o.value)).toEqual(['2025', '2024', '2023']);
    expect(yearOptions([2025], 2025)).toEqual([{ value: '2025', label: '2025' }]);
    expect(yearOptions([], 2026)).toEqual([{ value: '2026', label: '2026' }]);
  });
});

describe('shown figures', () => {
  it('gives an amount its share of the total, and 0 for a zero total', () => {
    expect(shareOfTotal(25, 100)).toBe(25);
    expect(shareOfTotal(5, 0)).toBe(0);
    expect(shareOfTotal(200, 100)).toBe(100);
  });

  it('lines months and weekdays up by number', () => {
    expect(monthAmounts([{ month: 12, amount: 5, count: 1 }])).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 5]);
    expect(weekdayCounts([{ weekday: 7, amount: 1, count: 3 }])).toEqual([0, 0, 0, 0, 0, 0, 3]);
  });

  it('names a payment by its label, then its category, then "Payment"', () => {
    const [p] = wrapped().biggestPayments;
    expect(paymentTitle(p)).toBe('Zxqv Diner');
    expect(paymentTitle({ ...p, label: null })).toBe('Food');
    expect(paymentTitle({ ...p, label: null, categoryName: null })).toBe('Payment');
  });

  it('is empty only with nothing to show', () => {
    const none = { total: 0, count: 0, median: 0, average: 0, refunds: 0, net: 0 };
    const zero = { amount: 0, count: 0 };
    const nothing = { spend: none, moneyIn: [], setAside: [], cardBills: zero, selfTransfers: zero };
    const some = wrapped();
    expect(isEmptyYear(wrapped(nothing))).toBe(true);
    expect(isEmptyYear(wrapped({ ...nothing, spend: some.spend }))).toBe(false);
    expect(isEmptyYear(wrapped({ ...nothing, spend: { ...none, refunds: 50 } }))).toBe(false);
    expect(isEmptyYear(wrapped({ ...nothing, moneyIn: some.moneyIn }))).toBe(false);
    expect(isEmptyYear(wrapped({ ...nothing, setAside: some.setAside }))).toBe(false);
    expect(isEmptyYear(wrapped({ ...nothing, cardBills: some.cardBills }))).toBe(false);
    expect(isEmptyYear(wrapped({ ...nothing, selfTransfers: { amount: 100, count: 1 } }))).toBe(false);
  });
});
