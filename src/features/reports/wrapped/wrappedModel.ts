import { WRAPPED_HREF } from '@/features/reports/list/reportsListModel';
import { first, type SearchParamsRecord } from '@/features/shell/searchParams';

import type { WrappedPayment, WrappedResponse } from './wrapped.types';

/** The years the server accepts. */
const MIN_YEAR = 1900;
const MAX_YEAR = 2100;

export const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** Monday first, as the server numbers them (1..7). */
export const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** What a /reports/wrapped address asks for; a junk `?year=` is left out, so the server picks the year. */
export function parseWrappedUrl(params: SearchParamsRecord): { year?: number } {
  const raw = first(params.year) ?? '';
  const year = Number(raw);
  return /^\d{4}$/.test(raw) && year >= MIN_YEAR && year <= MAX_YEAR ? { year } : {};
}

export function wrappedUrl(year: number): string {
  return `${WRAPPED_HREF}?year=${year}`;
}

/** The years with transactions, newest first, always including the one the page shows. */
export function yearOptions(years: number[], selected: number): { value: string; label: string }[] {
  return [...new Set([...years, selected])].sort((a, b) => b - a).map((y) => ({ value: String(y), label: String(y) }));
}

/** An amount's share of the total as a percentage from 0 to 100; 0 when there is no total. */
export function shareOfTotal(amount: number, total: number): number {
  return total > 0 ? Math.min(Math.max((amount / total) * 100, 0), 100) : 0;
}

/** The twelve months' spending, in Jan..Dec order. */
export function monthAmounts(months: WrappedResponse['months']): number[] {
  return MONTH_LABELS.map((_, i) => months.find((m) => m.month === i + 1)?.amount ?? 0);
}

/** The payments made on each weekday, in Mon..Sun order. */
export function weekdayCounts(weekdays: WrappedResponse['weekdays']): number[] {
  return WEEKDAY_LABELS.map((_, i) => weekdays.find((d) => d.weekday === i + 1)?.count ?? 0);
}

export function paymentTitle(p: WrappedPayment): string {
  return p.label || p.categoryName || 'Payment';
}

/** True when the year has nothing to show: no spending, refunds, money in or other money out. */
export function isEmptyYear(data: WrappedResponse): boolean {
  return (
    data.spend.count === 0 &&
    data.spend.refunds === 0 &&
    data.moneyIn.length === 0 &&
    data.setAside.length === 0 &&
    data.cardBills.count === 0 &&
    data.selfTransfers.count === 0
  );
}
