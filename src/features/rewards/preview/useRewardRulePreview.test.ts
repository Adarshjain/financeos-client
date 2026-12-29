import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { CATEGORY_LIST_FIXTURE } from '@/lib/categoryList.fixtures';

import type { RewardRuleFormFields } from '../rules/form/useRewardRuleFormFields';
import { useRewardRulePreview } from './useRewardRulePreview';

const TAG = { id: 't1', name: 'Trip' };
const preview = (over: Partial<RewardRuleFormFields>) => {
  const fields = {
    previewAmount: '1000', previewDescription: '', previewMcc: '', previewChannel: 'NONE', previewCategories: [],
    previewCategoryKey: '', previewEmi: false, previewIntl: false, selectedCategories: [], selectedCategoryKeys: [],
    mccText: '', merchantPattern: '', merchantMatch: 'NONE', channels: [], minAmount: '', maxAmount: '',
    emiTreatment: 'INCLUDE', intlTreatment: 'INCLUDE', rewardType: 'CASH', accrualType: 'PERCENT', percentRate: '5',
    rounding: 'NONE', slabSize: '', pointsPerSlab: '', pointPrecision: '0', isTiered: false, tierRows: [],
    ...over,
  } as unknown as RewardRuleFormFields;
  return renderHook(() => useRewardRulePreview(fields, CATEGORY_LIST_FIXTURE)).result.current;
};

describe('useRewardRulePreview category condition', () => {
  it.each<[string, Partial<RewardRuleFormFields>, boolean]>([
    ['no category or MCC condition', {}, true],
    ['a tag among the rule’s tags', { selectedCategories: [TAG], previewCategories: [TAG] }, true],
    ['the category among the rule’s keys', { selectedCategoryKeys: ['food'], previewCategoryKey: 'food' }, true],
    ['a sub-category of a category in the keys', { selectedCategoryKeys: ['food'], previewCategoryKey: 'food.delivery' }, true],
    ['the sub-category itself in the keys', { selectedCategoryKeys: ['food.delivery'], previewCategoryKey: 'food.delivery' }, true],
    ['the parent of a sub-category key', { selectedCategoryKeys: ['food.delivery'], previewCategoryKey: 'food' }, false],
    ['another category', { selectedCategoryKeys: ['food'], previewCategoryKey: 'groceries' }, false],
    ['keys set and nothing picked', { selectedCategoryKeys: ['food'] }, false],
    ['a tag miss with a key hit', { selectedCategories: [TAG], selectedCategoryKeys: ['food'], previewCategoryKey: 'food' }, true],
    ['MCC only, matching', { mccText: '5812', previewMcc: '5812' }, true],
    ['MCC only, a category picked but no MCC', { mccText: '5812', previewCategoryKey: 'food' }, false],
    ['a key miss with an MCC hit', { selectedCategoryKeys: ['food'], mccText: '5812', previewMcc: '5812' }, true],
  ])('%s', (_name, over, matched) => {
    expect(preview(over)?.matched).toBe(matched);
  });
});
