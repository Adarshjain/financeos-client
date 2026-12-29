import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CATEGORY_LIST_FIXTURE } from '@/lib/categoryList.fixtures';
import type { RewardRule } from '@/lib/rewards.types';
import { renderWithQuery } from '@/test/renderWithQuery';

import { RuleDialog } from './RuleDialog';

const toast = vi.fn();
vi.mock('@/components/ds/Toast/Toast', async (orig) => ({
  ...(await orig<typeof import('@/components/ds/Toast/Toast')>()),
  showToast: (...args: unknown[]) => toast(...args),
}));
const create = vi.fn();
const update = vi.fn();
vi.mock('@/features/rewards/queries/useRewardRulesQueries', () => ({
  useCreateRewardRule: () => ({ mutate: create, isPending: false }),
  useUpdateRewardRule: () => ({ mutate: update, isPending: false }),
}));
vi.mock('../rulesRefresh', () => ({ useRefreshUsage: () => vi.fn() }));

beforeEach(() => vi.clearAllMocks());

describe('RuleDialog', () => {
  it('submitting the form from the Name field (Enter) runs the save validation', () => {
    renderWithQuery(
      <RuleDialog
        accountId="a1"
        categories={[]}
        categoryList={[]}
        capBuckets={[]}
        cardholders={[]}
        isBank={false}
        defaultRewardType="CASH"
        defaultPriority={1}
        onClose={vi.fn()}
      />,
    );
    fireEvent.submit(screen.getByLabelText('Name').closest('form') as HTMLFormElement);
    expect(toast).toHaveBeenCalledWith('Rule name is required.', expect.anything());
  });
});

const TAGS = [{ id: 't1', name: 'Trip' }, { id: 't2', name: 'Work' }];
const saved = {
  id: 'r1',
  name: 'Food 5%',
  priority: 1,
  stacking: 'EXCLUSIVE',
  accrualType: 'PERCENT',
  percentRate: 5,
  categories: [{ id: 't1', name: 'Trip' }],
  categoryKeys: ['food.delivery', 'retired.key'],
} as RewardRule;

const open = (props: { rule?: RewardRule; cloneFrom?: RewardRule } = {}) =>
  renderWithQuery(
    <RuleDialog
      accountId="a1"
      categories={TAGS}
      categoryList={CATEGORY_LIST_FIXTURE}
      capBuckets={[]}
      cardholders={[]}
      isBank={false}
      defaultRewardType="CASH"
      defaultPriority={1}
      onClose={vi.fn()}
      {...props}
    />,
  );
const combobox = (label: string) => screen.getByRole('combobox', { name: new RegExp(`^${label}`) });
const toggle = (label: string, ...options: string[]) => {
  fireEvent.click(combobox(label));
  for (const name of options) fireEvent.click(screen.getByRole('option', { name }));
  fireEvent.click(combobox(label));
};
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save & recompute' }));
const nameAndRate = () => {
  fireEvent.change(screen.getByRole('textbox', { name: /^Name/ }), { target: { value: 'New rule' } });
  fireEvent.change(screen.getByRole('textbox', { name: /^Rate %/ }), { target: { value: '2' } });
};

describe('RuleDialog categories and tags', () => {
  it('lists the money-out categories, each followed by its sub-categories', () => {
    open();
    fireEvent.click(combobox('Categories'));
    const labels = screen.getAllByRole('option').map((o) => o.textContent);
    expect(labels.slice(0, 3)).toEqual(['Food', 'Food · Dining', 'Food · Delivery']);
    expect(labels).toContain('Groceries');
    expect(labels).not.toContain('Salary');
    expect(labels).not.toContain('Trip');
  });

  it('saves picked categories as keys and picked tags as ids', () => {
    open();
    nameAndRate();
    toggle('Categories', 'Food', 'Food · Delivery');
    toggle('Tags', 'Work');
    save();
    expect(create.mock.calls[0][0]).toMatchObject({ categoryKeys: ['food', 'food.delivery'], categoryIds: ['t2'] });
  });

  it('sends empty lists when nothing is picked', () => {
    open();
    nameAndRate();
    save();
    expect(create.mock.calls[0][0]).toMatchObject({ categoryKeys: [], categoryIds: [] });
  });

  it('preloads both on edit and keeps a key the list no longer has', () => {
    open({ rule: saved });
    expect(combobox('Categories')).toHaveTextContent('Food · Delivery');
    expect(combobox('Tags')).toHaveTextContent('Trip');
    fireEvent.click(combobox('Categories'));
    expect(screen.getByRole('option', { name: 'retired.key' })).toBeInTheDocument();
    fireEvent.click(combobox('Categories'));
    save();
    expect(update.mock.calls[0][0].body).toMatchObject({ categoryKeys: ['food.delivery', 'retired.key'], categoryIds: ['t1'] });
  });

  it('copies both into a clone', () => {
    open({ cloneFrom: saved });
    save();
    expect(create.mock.calls[0][0]).toMatchObject({ categoryKeys: ['food.delivery', 'retired.key'], categoryIds: ['t1'] });
  });

  it('tests the rule against one picked category, or none, beside the preview tags', () => {
    open({ rule: saved });
    fireEvent.click(screen.getByRole('button', { name: /Test this rule/ }));
    const [, previewTags] = screen.getAllByRole('combobox', { name: /^Tags/ });
    expect(previewTags).toBeInTheDocument();
    expect(screen.getByText(/Category\/MCC not covered/)).toBeInTheDocument();
    fireEvent.click(combobox('Category(?!\\w)'));
    expect(screen.getAllByRole('option')[0]).toHaveTextContent('None');
    fireEvent.click(screen.getByRole('option', { name: 'Food · Delivery' }));
    expect(screen.queryByText(/Category\/MCC not covered/)).not.toBeInTheDocument();
    expect(screen.getByText(/^Matches/)).toBeInTheDocument();
  });
});
