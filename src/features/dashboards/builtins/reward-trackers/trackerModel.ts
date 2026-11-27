// The wording and drill requests of the four reward tracker widgets. Pure: the bodies call these with a loaded tracker.

import { adhocKpi } from '@/features/dashboards/builtins/builtinModel';
import { nativeText } from '@/features/dashboards/builtins/rewards-earned/rewardsEarnedModel';
import { formatCount, formatDate, formatMoney } from '@/lib/format';
import { buildFilter, dateBetween } from '@/lib/reports.helpers';
import type { RunReportRequest } from '@/lib/reports.types';
import type { RewardTotalCard } from '@/lib/rewardTrackers.types';

/** "1 Nov – 30 Nov": a window's first and last day (both inclusive). */
export function windowRangeText(start: string | null | undefined, end: string | null | undefined): string {
  if (!start || !end) return '';
  return `${formatDate(start, 'list')} – ${formatDate(end, 'list')}`;
}

/** "Ends 30 Nov · 12 days left", or "Ends today" on the last day. */
export function endsText(windowEnd: string | null | undefined, daysLeft: number | null | undefined): string {
  if (daysLeft === 0) return 'Ends today';
  const ends = windowEnd ? `Ends ${formatDate(windowEnd, 'list')}` : '';
  if (daysLeft == null) return ends;
  return [ends, `${formatCount(daysLeft, ['day', 'days'])} left`].filter(Boolean).join(' · ');
}

/** What the window falls back to when the card has no statement / anniversary date yet. */
export function fallbackText(fallback: string | null | undefined): string | null {
  if (fallback === 'CALENDAR_MONTH') return 'No statement yet, so this uses the calendar month.';
  if (fallback === 'CALENDAR_YEAR') return 'No anniversary date set, so this uses the calendar year.';
  return null;
}

/** An amount in the tracker's unit: whole rupees, or points. */
export function unitAmountText(value: number | null | undefined, unit: string | null | undefined): string {
  if (value == null) return '';
  return unit === 'POINTS' ? formatCount(value, 'pts') : formatMoney(value);
}

/** Earned (or paid) in its own unit; points add "≈ ₹X" only when they have a rupee value. */
export function nativeAmountText(value: number | null | undefined, unit: string | null | undefined, valueInr: number | null | undefined): string {
  if (value == null) return '';
  const amount = value;
  if (unit === 'POINTS') {
    return nativeText({ key: '', cardId: null, card: '', cash: 0, points: amount, pointsValue: valueInr ?? 0, unvalued: valueInr == null });
  }
  return formatMoney(amount);
}

/** A rule's drill: its eligible spend on the card over the window. */
export function ruleSpendRequest(accountId: string, ruleId: string, windowStart: string, windowEnd: string): RunReportRequest {
  return adhocKpi('reward_earnings', 'basis', [
    buildFilter('card', 'is', accountId),
    buildFilter('rule', 'is', ruleId),
    buildFilter('effectiveDate', 'between', dateBetween(windowStart, windowEnd)),
  ]);
}

/** The rewards total's drill: reward value over the period, on one card when it is picked. */
export function totalRequest(from: string, to: string, accountId: string | null | undefined): RunReportRequest {
  const filters = [buildFilter('effectiveDate', 'between', dateBetween(from, to))];
  if (accountId) filters.push(buildFilter('card', 'is', accountId));
  return adhocKpi('reward_earnings', 'valueInr', filters);
}

/** A card of the total as the earned-this-year card row reads it. */
export function unvaluedPointsOf(card: RewardTotalCard): number {
  return card.points > 0 && (card.pointsValueInr == null || card.pointsValueInr <= 0) ? card.points : 0;
}

/** A usage bar's fill, 0-100. */
export function capPercent(used: number, cap: number): number {
  return cap > 0 ? Math.min(100, Math.max(0, (used / cap) * 100)) : 0;
}

/** Whether a bar can be drawn: a real, positive total to fill against. */
export function hasTotal(total: number | null | undefined): total is number {
  return total != null && total > 0;
}
