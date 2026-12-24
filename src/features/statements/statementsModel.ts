import type { DetailsValues } from '@/features/accounts/detail/statements/detailModel';
import { billStatusLabel } from '@/features/bills/billsModel';
import type { BillSpendSummaryResponse, BillStatus, CardBillResponse } from '@/lib/api/types';
import { formatDate, formatMoney } from '@/lib/format';
import type { ChartData } from '@/lib/reports.types';

type Digest = NonNullable<CardBillResponse['digest']>;

/** Statuses that still owe money (the "Still to pay" set). */
const OWING: readonly BillStatus[] = ['OPEN', 'PARTIAL', 'OVERDUE'];
/** Statuses a person can mark paid by hand. */
const MARKABLE: readonly BillStatus[] = ['OPEN', 'PARTIAL', 'OVERDUE', 'DUE_UNKNOWN'];

const isOwing = (b: CardBillResponse) => OWING.includes(b.status);

/** Overdue first, then open and partly paid, then unknown due, awaiting, paid and nothing due. */
const RANK: Record<BillStatus, number> = {
  OVERDUE: 0,
  OPEN: 1,
  PARTIAL: 1,
  DUE_UNKNOWN: 2,
  AWAITING_STATEMENT: 3,
  PAID: 4,
  NO_DUE: 5,
};

/** Dates compare as ISO strings; a missing date sorts last. */
function compareDue(a: string | null | undefined, b: string | null | undefined): number {
  if (a && b) return a < b ? -1 : a > b ? 1 : 0;
  if (a) return -1;
  if (b) return 1;
  return 0;
}

/** The order of the statement blocks: by status group, then due date (overdue and open groups), then card name. */
export function sortBills(bills: readonly CardBillResponse[]): CardBillResponse[] {
  return [...bills].sort((a, b) => {
    const byRank = RANK[a.status] - RANK[b.status];
    if (byRank !== 0) return byRank;
    if (RANK[a.status] <= 1) {
      const byDue = compareDue(a.paymentDueDate, b.paymentDueDate);
      if (byDue !== 0) return byDue;
    }
    return a.accountName.localeCompare(b.accountName);
  });
}

export interface StatementsUtilisation {
  /** 0 to 100 and beyond, overall used over limit. */
  pct: number;
  used: number;
  limit: number;
}

export interface StatementsNextDue {
  date: string;
  cardName: string;
  daysLeft: number | null;
}

export interface StatementsSummary {
  stillToPay: number;
  billed: number;
  paid: number;
  minimumDue: number;
  nextDue: StatementsNextDue | null;
  overdueCount: number;
  /** Null when no statement reports its purchases. */
  spentOnStatements: number | null;
  /** Null when no card reports spend since its statement. */
  spentSince: number | null;
  utilisation: StatementsUtilisation | null;
  /** Null unless above zero. */
  interestAndFees: number | null;
  /** Statements with no due amount yet, left out of the totals. */
  dueUnknownCount: number;
}

const sum = (values: (number | null | undefined)[]): number => values.reduce<number>((t, v) => t + (v ?? 0), 0);

/** Sum of the numbers present, or null when none is. */
function sumPresent(values: (number | null | undefined)[]): number | null {
  const present = values.filter((v): v is number => v != null);
  return present.length === 0 ? null : sum(present);
}

function nextDue(bills: readonly CardBillResponse[]): StatementsNextDue | null {
  const candidates = bills.filter((b) => (b.status === 'OPEN' || b.status === 'PARTIAL') && b.paymentDueDate);
  if (candidates.length === 0) return null;
  const [first] = [...candidates].sort(
    (a, b) => compareDue(a.paymentDueDate, b.paymentDueDate) || a.accountName.localeCompare(b.accountName),
  );
  return { date: first.paymentDueDate as string, cardName: first.accountName, daysLeft: first.daysUntilDue ?? null };
}

/** Cards sharing one limit count once: the limit once, and what is used of it once. */
function utilisation(bills: readonly CardBillResponse[]): StatementsUtilisation | null {
  const groups = new Map<string, { limit: number; used: number }>();
  for (const bill of bills) {
    const d = bill.digest;
    if (!d || d.creditLimit == null || d.utilizationPct == null) continue;
    const key = d.sharedLimitKey ?? bill.accountId;
    if (groups.has(key)) continue;
    groups.set(key, { limit: d.creditLimit, used: (d.utilizationPct / 100) * d.creditLimit });
  }
  if (groups.size === 0) return null;
  const limit = sum([...groups.values()].map((g) => g.limit));
  const used = sum([...groups.values()].map((g) => g.used));
  return limit > 0 ? { pct: (used / limit) * 100, used, limit } : null;
}

export function buildSummary(bills: readonly CardBillResponse[]): StatementsSummary {
  const owing = bills.filter(isOwing);
  const charges = bills.flatMap((b) => [b.digest?.financeCharges, b.digest?.feesAndCharges]);
  const interestAndFees = sum(charges);
  return {
    stillToPay: sum(owing.map((b) => b.remainingAmount)),
    billed: sum(bills.map((b) => (b.statementId && (b.totalAmountDue ?? 0) > 0 ? b.totalAmountDue : 0))),
    paid: sum(bills.map((b) => b.paidAmount)),
    minimumDue: sum(owing.map((b) => b.minimumAmountDue)),
    nextDue: nextDue(bills),
    overdueCount: bills.filter((b) => b.status === 'OVERDUE').length,
    spentOnStatements: sumPresent(bills.map((b) => b.digest?.totalPurchases)),
    spentSince: sumPresent(bills.map((b) => b.unbilledAmount)),
    utilisation: utilisation(bills),
    interestAndFees: interestAndFees > 0 ? interestAndFees : null,
    dueUnknownCount: bills.filter((b) => b.status === 'DUE_UNKNOWN').length,
  };
}

const MAX_SPEND_IDS = 50;

/** Statement ids for the spend query (at most 50, the server's limit): de-duplicated and sorted so the query key is stable. Bills with no statement are left out. */
export function spendStatementIds(bills: readonly CardBillResponse[]): string[] {
  return [...new Set(bills.map((b) => b.statementId).filter((id): id is string => Boolean(id)))].sort().slice(0, MAX_SPEND_IDS);
}

/** The spend section shows only when the statements have debits. */
export function hasSpend(spend: BillSpendSummaryResponse | null | undefined): spend is BillSpendSummaryResponse {
  return Boolean(spend && spend.transactionCount > 0);
}

/** One row per category, in the shape ChartBreakdown reads: total, share of the whole spend and count. */
export function spendChartData(spend: BillSpendSummaryResponse): ChartData {
  return {
    type: 'CHART',
    chartType: 'breakdown',
    dimension: 'category',
    categories: spend.categories.map((c) => c.name),
    series: [{ name: 'Spend', data: spend.categories.map((c) => c.total) }],
    measure: { field: 'spend', aggregation: 'sum' },
    meta: { rowCount: spend.transactionCount, dateRange: null },
    breakdown: {
      rows: spend.categories.map((c) => ({
        count: c.transactionCount,
        avg: c.transactionCount > 0 ? c.total / c.transactionCount : null,
        previousCount: null,
        subRows: [],
      })),
      total: spend.totalSpend,
      previousTotal: null,
    },
  };
}

export interface PurchasesChange {
  direction: 'more' | 'less' | 'same';
  /** Absolute difference. */
  amount: number;
  previousPeriodEnd: string | null;
}

/** This statement's purchases against the previous statement's; null unless both are known. */
export function purchasesChange(digest: Digest | null | undefined): PurchasesChange | null {
  if (!digest || digest.totalPurchases == null || digest.previousTotalPurchases == null) return null;
  const diff = digest.totalPurchases - digest.previousTotalPurchases;
  return {
    direction: diff > 0 ? 'more' : diff < 0 ? 'less' : 'same',
    amount: Math.abs(diff),
    previousPeriodEnd: digest.previousPeriodEnd ?? null,
  };
}

/** "₹5,000.00 more than the 5 Oct 26 statement", "Same as the 5 Oct 26 statement". */
export function purchasesChangeText(change: PurchasesChange): string {
  const than = change.previousPeriodEnd ? `the ${formatDate(change.previousPeriodEnd, 'full')} statement` : 'the previous statement';
  if (change.direction === 'same') return `Same as ${than}`;
  return `${formatMoney(change.amount, { decimals: 'exact' })} ${change.direction} than ${than}`;
}

/** Whether "Mark paid" is offered: the bill has a statement and still owes (or its amount is unknown). */
export function canMarkPaid(bill: Pick<CardBillResponse, 'statementId' | 'status'>): boolean {
  return Boolean(bill.statementId) && MARKABLE.includes(bill.status);
}

/** The one status line of the due block; null when there is nothing to say. */
export function dueLine(
  bill: Pick<CardBillResponse, 'status' | 'daysUntilDue'>,
  paidOn: string | null,
): string | null {
  const days = bill.daysUntilDue;
  switch (bill.status) {
    case 'PAID':
      return paidOn ? `Paid on ${formatDate(paidOn, 'full')}` : null;
    case 'OVERDUE': {
      const n = days == null ? 1 : Math.max(1, -days);
      return `Overdue by ${n} ${n === 1 ? 'day' : 'days'}`;
    }
    case 'OPEN':
    case 'PARTIAL':
      if (days == null) return null;
      if (days <= 0) return 'Due today';
      return `Due in ${days} ${days === 1 ? 'day' : 'days'}`;
    default:
      return null;
  }
}

const STATUS_TONE: Record<BillStatus, 'neutral' | 'warning' | 'success' | 'danger'> = {
  OVERDUE: 'danger',
  OPEN: 'neutral',
  PARTIAL: 'warning',
  PAID: 'success',
  NO_DUE: 'neutral',
  DUE_UNKNOWN: 'warning',
  AWAITING_STATEMENT: 'neutral',
};

/** The status word and its tone; the words are the app's own (`billStatusLabel`). */
export function statusWord(status: BillStatus): { label: string; tone: 'neutral' | 'warning' | 'success' | 'danger' } {
  return { label: billStatusLabel(status), tone: STATUS_TONE[status] };
}

const MONTH_SHORT = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

/** The DateTile's day and month for a YYYY-MM-DD date. */
export function dateTileParts(date: string): { day: number; monthLabel: string } {
  const [, m, d] = date.split('-').map(Number);
  return { day: d, monthLabel: MONTH_SHORT[m - 1] };
}

/** The masked card number, written as `billCardLabel` writes it: "••4321". */
export const maskedLast4 = (last4: string) => `••${last4}`;

/** "Statement · 5 Oct 26": the dialog's name for a statement. */
export function statementLabel(bill: Pick<CardBillResponse, 'periodEnd'>): string {
  return bill.periodEnd ? `Statement · ${formatDate(bill.periodEnd, 'full')}` : 'Statement';
}

/** The values EditDetailsDialog starts from, as StatementDetailCard builds them. */
export function detailsInitial(bill: CardBillResponse): DetailsValues {
  return {
    periodStart: bill.periodStart ?? null,
    periodEnd: bill.periodEnd ?? null,
    dueDate: bill.paymentDueDate ?? null,
    totalDue: bill.totalAmountDue ?? null,
    minimumDue: bill.minimumAmountDue ?? null,
  };
}

/** "Acme Card · in 5 days": the Next due caption. */
export function nextDueCaption(next: StatementsNextDue): string {
  const { daysLeft } = next;
  if (daysLeft == null) return next.cardName;
  if (daysLeft <= 0) return `${next.cardName} · due today`;
  return `${next.cardName} · in ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'}`;
}
