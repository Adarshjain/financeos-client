import type { BillSpendSummaryResponse, BillSpendTransactionResponse, CardBillResponse } from '@/lib/api/types';

let seq = 0;

/** An invented card bill; every field can be overridden. */
export function bill(over: Partial<CardBillResponse> = {}): CardBillResponse {
  seq += 1;
  return {
    accountId: `acc-${seq}`,
    accountName: `Card ${seq}`,
    status: 'OPEN',
    missingDetails: [],
    muted: false,
    paidSource: 'NONE',
    payments: [],
    statementId: `st-${seq}`,
    ...over,
  };
}

/** An invented counted debit; every field can be overridden. */
export function spendTx(over: Partial<BillSpendTransactionResponse> = {}): BillSpendTransactionResponse {
  return {
    transactionId: 'tx-x',
    accountId: 'acc-1',
    accountName: 'Card A',
    date: '2026-10-03',
    description: 'Grocery Mart',
    amount: 1500.5,
    categoryKey: 'food',
    categoryName: 'Food',
    ...over,
  };
}

export function spendSummary(over: Partial<BillSpendSummaryResponse> = {}): BillSpendSummaryResponse {
  return {
    totalSpend: 3000,
    transactionCount: 3,
    categories: [
      { categoryKey: 'food', name: 'Food', total: 2000, transactionCount: 2 },
      { name: 'Uncategorised', total: 1000, transactionCount: 1 },
    ],
    largest: [
      {
        transactionId: 'tx-1',
        accountId: 'acc-1',
        accountName: 'Card A',
        date: '2026-10-03',
        description: 'Grocery Mart',
        amount: 1500.5,
        categoryKey: 'food',
        categoryName: 'Food',
      },
    ],
    largestByStatement: [],
    ...over,
  };
}
