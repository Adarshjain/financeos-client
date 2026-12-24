import type { WrappedResponse } from './wrapped.types';

export function wrapped(overrides: Partial<WrappedResponse> = {}): WrappedResponse {
  return {
    year: 2025,
    years: [2025, 2024],
    spend: { total: 4000, count: 4, median: 900, average: 1000, refunds: 500, net: 3500 },
    months: Array.from({ length: 12 }, (_, i) => ({ month: i + 1, amount: i === 6 ? 4000 : 0, count: i === 6 ? 4 : 0 })),
    categories: [
      { key: 'food', name: 'Food', amount: 3000, count: 3 },
      { key: null, name: 'Uncategorized', amount: 1000, count: 1 },
    ],
    biggestPayments: [
      { transactionId: 't1', date: '2025-07-18', label: 'Zxqv Diner', categoryName: 'Food', accountName: 'Zxqv Bank', amount: 2000.5 },
      { transactionId: 't2', date: '2025-07-19', label: null, categoryName: null, accountName: null, amount: 800 },
    ],
    biggestDays: [{ date: '2025-07-20', amount: 2100, count: 2 }],
    weekdays: Array.from({ length: 7 }, (_, i) => ({ weekday: i + 1, amount: 0, count: i === 0 ? 4 : 0 })),
    accounts: [{ accountId: 'a1', name: 'Zxqv Card', type: 'credit_card', amount: 4000, count: 4 }],
    setAside: [{ key: 'gifts', name: 'Gifts', amount: 700, count: 1 }],
    cardBills: { amount: 1500, count: 1 },
    selfTransfers: { amount: 0, count: 0 },
    moneyIn: [{ key: 'salary', name: 'Salary', amount: 90000, count: 2 }],
    moneyInTotal: 90000,
    ...overrides,
  };
}
