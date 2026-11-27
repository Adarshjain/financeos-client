import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// The actions run in-process here and reach the API through the same mocked `api` these tests already drive.
vi.mock('@/lib/api/server', async () => ({ serverApi: (await import('@/lib/api/client')).api }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
const api = vi.hoisted(() => ({ GET: vi.fn(), POST: vi.fn(), PUT: vi.fn(), DELETE: vi.fn() }));
vi.mock('@/lib/api/client', async (orig) => ({ ...(await orig<typeof import('@/lib/api/client')>()), api }));

import type { BuiltinParamResponse, BuiltinWidgetResponse, WidgetParams } from '@/lib/dashboards.types';
import { renderWithQuery } from '@/test/renderWithQuery';

import { ParamFields } from './ParamFields';
import { useBuiltinParamsForm } from './useBuiltinParamsForm';

const user = userEvent.setup({ pointerEventsCheck: 0 });

const def = (params: BuiltinParamResponse[], key = 'w'): BuiltinWidgetResponse => ({ key, label: 'W', description: '', category: 'c', kind: 'component', minW: 50, params });

function Form({ d, stored, onForm }: { d: BuiltinWidgetResponse; stored?: WidgetParams; onForm: (f: ReturnType<typeof useBuiltinParamsForm>) => void }) {
  const form = useBuiltinParamsForm(d, stored);
  onForm(form);
  return <ParamFields form={form} />;
}

function show(d: BuiltinWidgetResponse, stored?: WidgetParams) {
  let latest!: ReturnType<typeof useBuiltinParamsForm>;
  renderWithQuery(<Form d={d} stored={stored} onForm={(f) => (latest = f)} />);
  return () => latest;
}

const cards = [
  { id: 'c1', name: 'HDFC Regalia Gold', type: 'credit_card', closedOn: null },
  { id: 'c2', name: 'Old card', type: 'credit_card', closedOn: '2020-01-01' },
  { id: 'a1', name: 'Salary', type: 'bank_account', closedOn: null },
];

beforeEach(() => {
  vi.clearAllMocks();
  api.GET.mockImplementation(async (path: string) => {
    if (path === '/api/v1/accounts') return { data: cards };
    if (path === '/api/v1/loans') return { data: { content: [{ id: 'l1', name: 'Home loan' }] } };
    return { data: [] };
  });
});

describe('ParamFields', () => {
  it('renders nothing for a built-in without editable params', () => {
    const { container } = renderWithQuery(<Form d={def([])} onForm={() => undefined} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('an int is a bounded number with its range as help and its error', async () => {
    const form = show(def([{ name: 'days', type: 'int', required: false, min: 1, max: 90, defaultValue: 14 }]));
    const input = screen.getByLabelText('Days ahead');
    expect(input).toHaveValue(14);
    expect(screen.getByText('Between 1 and 90.')).toBeInTheDocument();
    await user.clear(input);
    await user.type(input, '120');
    expect(screen.getByText('At most 90')).toBeInTheDocument();
    expect(form().valid).toBe(false);
  });

  it('an enum is a dropdown of its options', async () => {
    const form = show(def([{ name: 'sortOrder', type: 'enum', required: false, options: ['value', 'change'], defaultValue: 'value' }]));
    await user.click(screen.getByRole('combobox', { name: /Sort order/ }));
    await user.click(await screen.findByRole('option', { name: 'Change' }));
    await waitFor(() => expect(form().params()).toEqual({ sortOrder: 'change' }));
  });

  it('a required card is the account picker over open cards only, and picking it makes the form valid', async () => {
    const form = show(def([{ name: 'accountId', type: 'uuid', ref: 'credit_card', required: true }]));
    expect(form().valid).toBe(false);
    await user.click(screen.getByRole('combobox', { name: /Card/ }));
    expect(await screen.findByRole('option', { name: /HDFC Regalia Gold/ })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /Old card/ })).toBeNull();
    expect(screen.queryByRole('option', { name: /Salary/ })).toBeNull();
    await user.click(screen.getByRole('option', { name: /HDFC Regalia Gold/ }));
    await waitFor(() => expect(form().params()).toEqual({ accountId: 'c1' }));
    expect(form().valid).toBe(true);
  });

  it('an optional card offers "All cards", which leaves it unset', async () => {
    const form = show(def([{ name: 'accountId', type: 'uuid', ref: 'credit_card', required: false }]), { accountId: 'c1' });
    await user.click(await screen.findByRole('combobox', { name: /Card/ }));
    await user.click(await screen.findByRole('option', { name: 'All cards' }));
    await waitFor(() => expect(form().params()).toEqual({}));
  });

  it('an account is any open account; a loan is an active loan', async () => {
    const accountForm = show(def([{ name: 'accountId', type: 'uuid', ref: 'account', required: true }]));
    await user.click(screen.getByRole('combobox', { name: /Account/ }));
    expect(await screen.findByRole('option', { name: /Salary/ })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /HDFC Regalia Gold/ })).toBeInTheDocument();
    expect(accountForm().valid).toBe(false);
  });

  it('a loan param picks from the active loans', async () => {
    const form = show(def([{ name: 'loanId', type: 'uuid', ref: 'loan', required: true }]));
    await user.click(screen.getByRole('combobox', { name: /Loan/ }));
    await user.click(await screen.findByRole('option', { name: 'Home loan' }));
    await waitFor(() => expect(form().params()).toEqual({ loanId: 'l1' }));
  });

  it('a stored card that is no longer offered blocks a required param, and an optional one can go back to All', async () => {
    const required = show(def([{ name: 'accountId', type: 'uuid', ref: 'credit_card', required: true }]), { accountId: 'gone' });
    expect(await screen.findByText(/This card is no longer available\. Choose another to save\./)).toBeInTheDocument();
    await waitFor(() => expect(required().valid).toBe(false));
  });

  it('an optional stored card that is gone offers Use All cards', async () => {
    const form = show(def([{ name: 'accountId', type: 'uuid', ref: 'credit_card', required: false }]), { accountId: 'gone' });
    await user.click(await screen.findByRole('button', { name: 'Use All cards' }));
    await waitFor(() => expect(form().params()).toEqual({}));
    expect(screen.queryByRole('button', { name: 'Use All cards' })).toBeNull();
  });

  it('says there is nothing to choose from when the user has no open cards', async () => {
    api.GET.mockImplementation(async () => ({ data: [] }));
    show(def([{ name: 'accountId', type: 'uuid', ref: 'credit_card', required: true }]));
    expect(await screen.findByText('No open credit cards to choose from.')).toBeInTheDocument();
  });
});

describe('reward object refs (a card, then one of its rules, milestones or caps)', () => {
  const allRules = [
    { id: 'r1', name: 'Dining 5%', accountId: 'c1' },
    { id: 'r2', name: 'Travel 3%', accountId: 'c1' },
    { id: 'r3', name: 'Fuel 2%', accountId: 'c3' },
    { id: 'r4', name: 'Closed rule', accountId: 'c2' },
  ];
  const serve = (extraCards: object[] = [], rules = allRules) =>
    api.GET.mockImplementation(async (path: string) => {
      if (path === '/api/v1/accounts') return { data: [...cards, ...extraCards] };
      if (path === '/api/v1/reward-rules') return { data: rules };
      if (path === '/api/v1/reward-milestones') return { data: [{ id: 'm1', name: 'Annual bonus', accountId: 'c1' }] };
      return { data: [] };
    });
  const requests = (path: string) => api.GET.mock.calls.filter((c) => c[0] === path);
  const ruleDef = () => def([{ name: 'ruleId', type: 'uuid', ref: 'reward_rule', required: true }], 'rule_tracker');
  const third = { id: 'c3', name: 'SBI Cashback', type: 'credit_card', closedOn: null };

  it('lists only the cards that have a rule, the rule picker waits for the card, and picking both makes the form valid', async () => {
    serve([third]);
    const form = show(ruleDef());
    expect(form().valid).toBe(false);
    await waitFor(() => expect(screen.getByRole('combobox', { name: /^Rule/ })).toBeDisabled());
    await user.click(screen.getByRole('combobox', { name: /^Card/ }));
    expect(await screen.findByRole('option', { name: /HDFC Regalia Gold/ })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /SBI Cashback/ })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /Salary/ })).toBeNull();
    // One request for every rule, not one per card, and never with an account id.
    expect(requests('/api/v1/reward-rules')).toHaveLength(1);
    expect(requests('/api/v1/reward-rules')[0][1]?.params?.query).toEqual({});
    await user.click(screen.getByRole('option', { name: /HDFC Regalia Gold/ }));
    await user.click(screen.getByRole('combobox', { name: /^Rule/ }));
    expect(await screen.findByRole('option', { name: 'Dining 5%' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Fuel 2%' })).toBeNull();
    await user.click(screen.getByRole('option', { name: 'Travel 3%' }));
    await waitFor(() => expect(form().params()).toEqual({ ruleId: 'r2' }));
    expect(form().valid).toBe(true);
  });

  it('a rule saved on a closed card fills both pickers and can be saved', async () => {
    serve([third]);
    const form = show(ruleDef(), { ruleId: 'r4' });
    await waitFor(() => expect(screen.getByRole('combobox', { name: /^Card/ })).toHaveTextContent('Old card'));
    expect(screen.getByRole('combobox', { name: /^Rule/ })).toHaveTextContent('Closed rule');
    expect(screen.queryByText(/no longer available/)).toBeNull();
    expect(form().valid).toBe(true);
    expect(form().params()).toEqual({ ruleId: 'r4' });
  });

  it('a saved rule fills both pickers', async () => {
    serve([third]);
    show(ruleDef(), { ruleId: 'r3' });
    await waitFor(() => expect(screen.getByRole('combobox', { name: /^Card/ })).toHaveTextContent('SBI Cashback'));
    expect(screen.getByRole('combobox', { name: /^Rule/ })).toHaveTextContent('Fuel 2%');
  });

  it('choosing another card clears the rule and blocks saving until one is picked', async () => {
    serve([third]);
    const form = show(ruleDef(), { ruleId: 'r1' });
    await waitFor(() => expect(form().valid).toBe(true));
    await user.click(screen.getByRole('combobox', { name: /^Card/ }));
    await user.click(await screen.findByRole('option', { name: /SBI Cashback/ }));
    await waitFor(() => expect(form().valid).toBe(false));
    expect(form().params()).toEqual({});
  });

  it('a saved rule that no longer exists shows "No longer available" and blocks saving', async () => {
    serve();
    const form = show(ruleDef(), { ruleId: 'gone' });
    expect(await screen.findByText(/This rule is no longer available\. Choose another to save\./)).toBeInTheDocument();
    await waitFor(() => expect(form().valid).toBe(false));
    await user.click(screen.getByRole('combobox', { name: /^Rule/ }));
    expect(await screen.findByRole('option', { name: 'No longer available' })).toHaveAttribute('aria-disabled', 'true');
  });

  it('a milestone is picked the same way, from the cards that have one', async () => {
    serve();
    const form = show(def([{ name: 'milestoneId', type: 'uuid', ref: 'reward_milestone', required: true }], 'milestone_tracker'));
    await user.click(await screen.findByRole('combobox', { name: /^Card/ }));
    await user.click(await screen.findByRole('option', { name: /HDFC Regalia Gold/ }));
    await user.click(screen.getByRole('combobox', { name: /^Milestone/ }));
    await user.click(await screen.findByRole('option', { name: 'Annual bonus' }));
    await waitFor(() => expect(form().params()).toEqual({ milestoneId: 'm1' }));
  });

  it('says so when no card has a cap', async () => {
    serve();
    show(def([{ name: 'capBucketId', type: 'uuid', ref: 'reward_cap_bucket', required: true }], 'cap_tracker'));
    expect(await screen.findByText('No caps to choose from.')).toBeInTheDocument();
  });

  it('the rewards total period reads in plain words and the card is optional', async () => {
    serve();
    const form = show(
      def(
        [
          { name: 'period', type: 'enum', required: false, options: ['this_month', 'previous_month', 'current_fy', 'prev_fy', 'last_12_months'], defaultValue: 'current_fy' },
          { name: 'accountId', type: 'uuid', ref: 'credit_card', required: false },
        ],
        'rewards_total',
      ),
    );
    expect(screen.getByRole('combobox', { name: /Period/ })).toHaveTextContent('This financial year');
    await user.click(screen.getByRole('combobox', { name: /Period/ }));
    const labels = (await screen.findAllByRole('option')).map((o) => o.textContent);
    expect(labels).toEqual(['This month', 'Last month', 'This financial year', 'Last financial year', 'Last 12 months']);
    await user.click(screen.getByRole('option', { name: 'Last month' }));
    await waitFor(() => expect(form().params()).toEqual({ period: 'previous_month' }));
  });
});
