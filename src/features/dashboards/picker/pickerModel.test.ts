import { describe, expect, it } from 'vitest';

import type { BuiltinWidgetResponse } from '@/lib/dashboards.types';
import type { ReportSummaryResponse } from '@/lib/reports.types';

import { builtinMeta, filterBuiltins, filterReports, newBuiltinStep, reportDescription, reportMeta, visibleCategories } from './pickerModel';

const def = (over: Partial<BuiltinWidgetResponse>): BuiltinWidgetResponse => ({ key: 'k', label: 'Label', description: 'Does a thing', category: 'c', kind: 'template', minW: 50, params: [], ...over });

describe('builtinMeta', () => {
  it('names the width and what the widget needs', () => {
    const d = def({ minW: 50, params: [{ name: 'accountId', type: 'uuid', ref: 'credit_card', required: true }] });
    expect(builtinMeta(d, false)).toBe('Half width · needs: card');
    expect(builtinMeta(d, true)).toBe('Selected · needs: card');
  });

  it('shows an optional param with its default, and the width from the minimum', () => {
    expect(builtinMeta(def({ minW: 100, params: [{ name: 'n', type: 'int', required: false, defaultValue: 5 }] }), false)).toBe('Full width · n = 5');
    expect(builtinMeta(def({ minW: 25 }), false)).toBe('Quarter width');
    expect(builtinMeta(def({ minW: 25 }), true)).toBe('Selected');
  });

  it('starts a new built-in full when its minimum is the whole grid, a quarter when it allows one, else half', () => {
    expect([100, 25, 2, 50, 70].map((minW) => newBuiltinStep({ minW }))).toEqual(['full', 'quarter', 'quarter', 'half', 'three-quarters']);
  });

  it('reads the reward trackers: what object they need, and the total\'s period in words', () => {
    const tracker = def({ minW: 25, params: [{ name: 'ruleId', type: 'uuid', ref: 'reward_rule', required: true }] });
    expect(builtinMeta(tracker, false)).toBe('Quarter width · needs: rule');
    expect(builtinMeta(def({ minW: 25, params: [{ name: 'milestoneId', type: 'uuid', ref: 'reward_milestone', required: true }] }), false)).toBe('Quarter width · needs: milestone');
    expect(builtinMeta(def({ minW: 25, params: [{ name: 'capBucketId', type: 'uuid', ref: 'reward_cap_bucket', required: true }] }), false)).toBe('Quarter width · needs: cap');
    const total = def({
      minW: 25,
      params: [
        { name: 'period', type: 'enum', required: false, options: ['this_month', 'current_fy'], defaultValue: 'current_fy' },
        { name: 'accountId', type: 'uuid', ref: 'credit_card', required: false },
      ],
    });
    expect(builtinMeta(total, false)).toBe('Quarter width · period = this financial year');
  });
});

describe('reports and search', () => {
  const r = (name: string, description: string | null, type: 'KPI' | 'TABLE' = 'KPI') => ({ id: name, name, description, type }) as ReportSummaryResponse;

  it('describes a report by its own description, else its kind', () => {
    expect(reportDescription(r('A', 'Monthly spend'))).toBe('Monthly spend');
    expect(reportDescription(r('B', null, 'TABLE'))).toBe('Table report');
    expect(reportMeta(false)).toBe('Half width');
    expect(reportMeta(true)).toBe('Selected');
  });

  it('filters built-ins by label or description, and reports by name or type (the Legacy search), ignoring case', () => {
    const list = [def({ key: 'a', label: 'Net worth', description: 'Assets minus loans' }), def({ key: 'b', label: 'Bills due', description: 'Each card' })];
    expect(filterBuiltins(list, 'all', 'NET').map((d) => d.key)).toEqual(['a']);
    expect(filterBuiltins(list, 'all', 'card').map((d) => d.key)).toEqual(['b']);
    expect(filterBuiltins(list, 'all', '  ')).toHaveLength(2);
    const reports = [r('Spend by category', null), r('Rewards', 'Points earned')];
    expect(filterReports(reports, 'all', 'rewards').map((x) => x.name)).toEqual(['Rewards']);
    expect(filterReports(reports, 'all', 'zzz')).toEqual([]);
  });
});

describe('visibleCategories', () => {
  const b = (category: string) => ({ category }) as BuiltinWidgetResponse;

  it('is All plus the categories that have built-ins, in the picker\'s order', () => {
    expect(visibleCategories([b('loans_lending'), b('overview'), b('overview')]).map((c) => c.id)).toEqual(['all', 'overview', 'loans_lending']);
  });

  it('leaves out a category the server added that the client does not name (it shows under All only), and offers just All when empty', () => {
    expect(visibleCategories([b('new_thing')]).map((c) => c.id)).toEqual(['all']);
    expect(visibleCategories([]).map((c) => c.id)).toEqual(['all']);
  });

  it('labels them as Legacy did', () => {
    expect(visibleCategories([b('cards_rewards'), b('loans_lending')]).map((c) => c.label)).toEqual(['All', 'Cards & rewards', 'Loans & lending']);
  });
});
