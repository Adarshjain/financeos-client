import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/link', () => ({
  default: ({ href, children, prefetch: _p, ...r }: { href: string; children?: React.ReactNode; prefetch?: boolean }) => (
    <a href={href} {...r}>
      {children}
    </a>
  ),
}));
vi.mock('@/lib/query/hooks/useBills', () => ({ useStatementBills: vi.fn(), useBillSpendSummary: vi.fn() }));
vi.mock('@/features/bills/MarkPaidDialog', () => ({
  MarkPaidDialog: (p: { open: boolean; statementId: string; cardName: string; remaining: number | null }) =>
    p.open ? (
      <div data-testid="mark-paid">
        {p.statementId}|{p.cardName}|{String(p.remaining)}
      </div>
    ) : null,
}));
vi.mock('@/features/accounts/detail/statements/EditDetailsDialog', () => ({
  EditDetailsDialog: (p: { open: boolean; statementId: string; statementLabel: string; initial: unknown }) =>
    p.open ? (
      <div data-testid="edit-details">
        {p.statementId}|{p.statementLabel}|{JSON.stringify(p.initial)}
      </div>
    ) : null,
}));

import { useBillSpendSummary, useStatementBills } from '@/lib/query/hooks/useBills';

import { bill, spendSummary, spendTx } from './statementsFixtures';
import { StatementsScreen } from './StatementsScreen';

const user = userEvent.setup({ pointerEventsCheck: 0 });
const refetch = vi.fn();

function mock(bills: ReturnType<typeof bill>[] | undefined, over: Record<string, unknown> = {}, spend?: ReturnType<typeof spendSummary>) {
  vi.mocked(useStatementBills).mockReturnValue({
    data: bills,
    error: null,
    isFetching: false,
    isPending: false,
    refetch,
    ...over,
  } as never);
  vi.mocked(useBillSpendSummary).mockReturnValue({ data: spend } as never);
}

const blocks = () => screen.getAllByTestId('statement-block');
const block = (i = 0) => within(blocks()[i]);

const FULL = bill({
  accountId: 'acc-full',
  accountName: 'Acme Gold',
  last4: '4321',
  status: 'OPEN',
  statementId: 'st-full',
  periodStart: '2026-09-05',
  periodEnd: '2026-10-04',
  paymentDueDate: '2026-10-24',
  daysUntilDue: 5,
  totalAmountDue: 12345.67,
  minimumAmountDue: 617.28,
  paidAmount: 1000,
  remainingAmount: 11345.67,
  unbilledAmount: 250.5,
  nextStatementExpectedOn: '2026-11-04',
  digest: {
    totalPurchases: 5000.25,
    previousTotalPurchases: 3000.25,
    previousPeriodEnd: '2026-09-04',
    paymentsReceived: 2000,
    financeCharges: 100.5,
    feesAndCharges: 50,
    previousBalance: 7000,
    availableCreditLimit: 80000,
    transactionCount: 14,
    creditLimit: 100000,
    utilizationPct: 20,
    rewardPointsEarned: 1200,
    rewardPointsBalance: 4500,
  },
});

beforeEach(() => {
  vi.clearAllMocks();
});

describe('StatementsScreen states', () => {
  it('shows the empty state with no action when there are no bills', () => {
    mock([]);
    render(<StatementsScreen />);
    expect(screen.getByText('No card statements yet')).toBeInTheDocument();
    expect(screen.getByText('Statements appear here once a credit card statement is imported.')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByText('Still to pay')).toBeNull();
  });

  it('shows a skeleton, not the summary, while loading', () => {
    mock(undefined, { isPending: true });
    render(<StatementsScreen />);
    expect(screen.queryByText('Still to pay')).toBeNull();
    expect(screen.queryByText('No card statements yet')).toBeNull();
  });

  it('shows an error banner with Retry when the load fails', async () => {
    mock(undefined, { error: new Error('boom') });
    render(<StatementsScreen />);
    expect(screen.getByText("Couldn't load statements.")).toBeInTheDocument();
    expect(screen.queryByText('No card statements yet')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(refetch).toHaveBeenCalled();
  });

  it('keeps the loaded statements and warns when only a refresh failed', () => {
    mock([FULL], { error: new Error('boom') });
    render(<StatementsScreen />);
    expect(screen.getByText("Couldn't refresh statements.")).toBeInTheDocument();
    expect(blocks()).toHaveLength(1);
  });

  it('asks for the spend of the listed statements, leaving out bills with no statement', () => {
    mock([FULL, bill({ status: 'AWAITING_STATEMENT', statementId: null })]);
    render(<StatementsScreen />);
    expect(useBillSpendSummary).toHaveBeenCalledWith(['st-full']);
  });
});

describe('StatementsScreen summary', () => {
  it('shows Still to pay as whole rupees with Billed, Paid and Minimum due beside it', () => {
    mock([FULL, bill({ status: 'PAID', totalAmountDue: 400, paidAmount: 400, remainingAmount: 0 })]);
    render(<StatementsScreen />);
    const hero = within(screen.getByTestId('statements-hero'));
    expect(hero.getByText('Still to pay')).toBeInTheDocument();
    expect(hero.getByText('₹11,346')).toBeInTheDocument();
    expect(hero.getByText('Billed')).toBeInTheDocument();
    expect(hero.getByText('₹12,746')).toBeInTheDocument();
    expect(hero.getByText('Paid')).toBeInTheDocument();
    expect(hero.getByText('₹1,400')).toBeInTheDocument();
    expect(hero.getByText('Minimum due')).toBeInTheDocument();
    expect(hero.getByText('₹617')).toBeInTheDocument();
    expect(screen.getByText('Across the latest statement of each card')).toBeInTheDocument();
  });

  it('puts the scope line above the hero', () => {
    mock([FULL]);
    render(<StatementsScreen />);
    const line = screen.getByText('Across the latest statement of each card');
    const hero = screen.getByTestId('statements-hero');
    expect(line.compareDocumentPosition(hero) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('shows next due with the card and days left, the spend figures and interest and fees', () => {
    mock([FULL]);
    render(<StatementsScreen />);
    expect(screen.getByText('Next due')).toBeInTheDocument();
    expect(screen.getByText('24 Oct 26')).toBeInTheDocument();
    expect(screen.getByText('Acme Gold · in 5 days')).toBeInTheDocument();
    expect(screen.getByText('Spent on these statements')).toBeInTheDocument();
    expect(screen.getByText('₹5,000')).toBeInTheDocument();
    expect(screen.getByText('Spent since')).toBeInTheDocument();
    expect(screen.getByText('₹251')).toBeInTheDocument();
    expect(screen.getByText('Interest and fees')).toBeInTheDocument();
    expect(screen.getByText('₹151')).toBeInTheDocument();
  });

  it('shows one utilisation bar with used of limit', () => {
    mock([FULL, bill({ digest: { creditLimit: 50000, utilizationPct: 40 } })]);
    render(<StatementsScreen />);
    expect(screen.getAllByRole('progressbar').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Utilisation 27% of ₹1,50,000')).toBeInTheDocument();
  });

  it('omits figures that have no data', () => {
    mock([bill({ status: 'PAID', paymentDueDate: '2026-10-24' })]);
    render(<StatementsScreen />);
    expect(screen.queryByText('Next due')).toBeNull();
    expect(screen.queryByText('Spent on these statements')).toBeNull();
    expect(screen.queryByText('Spent since')).toBeNull();
    expect(screen.queryByText('Interest and fees')).toBeNull();
    expect(screen.queryByText(/^Utilisation/)).toBeNull();
    expect(screen.queryByText(/overdue/)).toBeNull();
  });

  it('hides interest and fees when they are zero', () => {
    mock([bill({ digest: { financeCharges: 0, feesAndCharges: 0, totalPurchases: 10 } })]);
    render(<StatementsScreen />);
    expect(screen.queryByText('Interest and fees')).toBeNull();
  });

  it('shows the overdue count in the summary', () => {
    mock([
      bill({ status: 'OVERDUE', paymentDueDate: '2026-10-01', daysUntilDue: -3 }),
      bill({ status: 'OVERDUE', paymentDueDate: '2026-10-02', daysUntilDue: -2 }),
    ]);
    render(<StatementsScreen />);
    expect(within(screen.getByTestId('statements-hero')).getByText('2 overdue')).toBeInTheDocument();
  });

  it('warns about statements with no due amount, singular and plural', () => {
    mock([bill({ status: 'DUE_UNKNOWN' })]);
    const { unmount } = render(<StatementsScreen />);
    expect(screen.getByText('1 statement has no due date or amount yet, so Still to pay and Minimum due leave it out.')).toBeInTheDocument();
    unmount();
    mock([bill({ status: 'DUE_UNKNOWN' }), bill({ status: 'DUE_UNKNOWN' })]);
    render(<StatementsScreen />);
    expect(screen.getByText('2 statements have no due date or amount yet, so Still to pay and Minimum due leave them out.')).toBeInTheDocument();
  });

  it('shows no warning when every statement has a due amount', () => {
    mock([FULL]);
    render(<StatementsScreen />);
    expect(screen.queryByText(/no due date or amount yet/)).toBeNull();
  });
});

describe('StatementsScreen blocks', () => {
  it('orders the blocks by status then due date', () => {
    mock([
      bill({ accountName: 'Paid card', status: 'PAID' }),
      bill({ accountName: 'Open card', status: 'OPEN', paymentDueDate: '2026-11-01' }),
      bill({ accountName: 'Late card', status: 'OVERDUE', paymentDueDate: '2026-10-01' }),
    ]);
    render(<StatementsScreen />);
    expect(blocks().map((b) => within(b).getByRole('link', { name: 'View statements' }) && b.textContent?.match(/Late card|Open card|Paid card/)?.[0])).toEqual(['Late card', 'Open card', 'Paid card']);
  });

  it('shows the name, the status line, three figures with paise and the footer link, and nothing else', () => {
    mock([FULL]);
    render(<StatementsScreen />);
    const b = block();
    expect(b.getByText('Acme Gold')).toBeInTheDocument();
    expect(b.getByText('••4321')).toBeInTheDocument();
    expect(b.getByText('Due 24 Oct 26')).toBeInTheDocument();
    expect(b.getByText('Total due')).toBeInTheDocument();
    expect(b.getByText('₹12,345.67')).toBeInTheDocument();
    expect(b.getByText('Credits received')).toBeInTheDocument();
    expect(b.getByText('₹1,000.00')).toBeInTheDocument();
    expect(b.getByText('Remaining')).toBeInTheDocument();
    expect(b.getByText('₹11,345.67')).toBeInTheDocument();
    expect(b.getByRole('link', { name: 'View statements' })).toHaveAttribute('href', '/accounts/acc-full/statements');
    expect(b.getByRole('button', { name: 'More actions' })).toBeInTheDocument();
  });

  it('shows the figures in the order Total due, Credits received, Remaining, then the top transactions', () => {
    mock([FULL], {}, spendSummary({ largestByStatement: [{ statementId: 'st-full', transactions: [spendTx()] }] }));
    render(<StatementsScreen />);
    const text = blocks()[0].textContent ?? '';
    const order = ['Total due', 'Credits received', 'Remaining', 'Top transactions', 'Grocery Mart'].map((t) => text.indexOf(t));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect(order).toEqual([...order].sort((x, y) => x - y));
  });

  it('shows none of the removed content in a block', () => {
    mock([FULL], {}, spendSummary());
    render(<StatementsScreen />);
    const b = block();
    for (const gone of [
      'Minimum due',
      'Paid',
      'Purchases',
      'Payments received',
      'Interest',
      'Fees',
      'Previous balance',
      'Available limit',
      'Transactions',
      'Points earned',
      'Points balance',
      'Spent since statement',
      'Fill in',
    ]) {
      expect(b.queryByText(gone)).toBeNull();
    }
    expect(b.queryByText(/Period /)).toBeNull();
    expect(b.queryByText(/Due in \d+ days/)).toBeNull();
    expect(b.queryByText(/Next statement expected/)).toBeNull();
    expect(b.queryByText(/than the .* statement/)).toBeNull();
    expect(b.queryByText(/of ₹.* used/)).toBeNull();
    expect(b.queryByText(/Missing from this statement/)).toBeNull();
    expect(b.queryByRole('progressbar')).toBeNull();
    expect(b.queryByRole('button', { name: 'Fill in' })).toBeNull();
    expect(b.queryByText('24')).toBeNull();
    expect(b.queryByText('OCT')).toBeNull();
  });

  it('keeps a missing figure out, and a missing last 4 out', () => {
    mock([bill({ accountName: 'Bare', status: 'OPEN', remainingAmount: 70 })]);
    render(<StatementsScreen />);
    const b = block();
    expect(b.getByText('Remaining')).toBeInTheDocument();
    expect(b.queryByText('Total due')).toBeNull();
    expect(b.queryByText('Credits received')).toBeNull();
    expect(b.queryByText('••')).toBeNull();
  });

  it('does not render a card with no statement, and the summary leaves it out', () => {
    mock([
      FULL,
      bill({
        accountName: 'Waiting',
        status: 'AWAITING_STATEMENT',
        statementId: null,
        unbilledAmount: 1200.5,
        remainingAmount: 5000,
      }),
    ]);
    render(<StatementsScreen />);
    expect(blocks()).toHaveLength(1);
    expect(screen.queryByText('Waiting')).toBeNull();
    expect(screen.queryByText('Awaiting statement')).toBeNull();
    expect(screen.queryByText('Spent since')).toBeTruthy();
    expect(within(screen.getByTestId('statements-hero')).getByText('₹11,346')).toBeInTheDocument();
  });

  it('shows the empty state when every card lacks a statement', () => {
    mock([bill({ status: 'AWAITING_STATEMENT', statementId: null })]);
    render(<StatementsScreen />);
    expect(screen.getByText('No card statements yet')).toBeInTheDocument();
    expect(screen.queryByTestId('statement-block')).toBeNull();
  });

  it.each([
    ['OVERDUE', 'Overdue · due 19 Dec 26'],
    ['OPEN', 'Due 19 Dec 26'],
    ['PARTIAL', 'Partly paid · due 19 Dec 26'],
    ['PAID', 'Paid'],
    ['NO_DUE', 'Nothing due'],
  ] as const)('words %s as the status line "%s"', (status, line) => {
    mock([bill({ status, paymentDueDate: '2026-12-19' })]);
    render(<StatementsScreen />);
    expect(blocks()[0].textContent).toContain(line);
  });

  it('words a bill with no due date as Due date missing', () => {
    mock([bill({ status: 'DUE_UNKNOWN' })]);
    render(<StatementsScreen />);
    expect(block().getByText('Due date missing')).toBeInTheDocument();
  });

  it('adds a Closed word for a closed card', () => {
    mock([bill({ accountClosedOn: '2026-08-01' }), bill()]);
    render(<StatementsScreen />);
    expect(block(0).getByText('Closed')).toBeInTheDocument();
    expect(block(1).queryByText('Closed')).toBeNull();
  });

  it('lists the statement’s top transactions in the order given, with date, category and paise', () => {
    const second = bill({ accountName: 'Other', statementId: 'st-other', paymentDueDate: '2026-12-30' });
    mock(
      [FULL, second],
      {},
      spendSummary({
        largestByStatement: [
          {
            statementId: 'st-full',
            transactions: [
              spendTx({ transactionId: 't1', description: 'Big Store', amount: 4500.25, date: '2026-10-03', categoryName: 'Shopping' }),
              spendTx({ transactionId: 't2', description: null, amount: 900, date: '2026-10-05', categoryName: 'Food' }),
              spendTx({ transactionId: 't3', description: 'Small Cafe', amount: 120.5, date: '2026-10-06', categoryName: null }),
            ],
          },
        ],
      }),
    );
    render(<StatementsScreen />);
    const b = block(0);
    expect(b.getByText('Top transactions')).toBeInTheDocument();
    const text = blocks()[0].textContent ?? '';
    expect(text.indexOf('Big Store')).toBeLessThan(text.indexOf('Small Cafe'));
    expect(text.indexOf('₹4,500.25')).toBeLessThan(text.indexOf('₹900.00'));
    expect(text.indexOf('₹900.00')).toBeLessThan(text.indexOf('₹120.50'));
    expect(b.getByText('3 Oct · Shopping')).toBeInTheDocument();
    expect(b.getByText('5 Oct · Food')).toBeInTheDocument();
    expect(b.getByText('6 Oct')).toBeInTheDocument();
    expect(b.getAllByText('Food').length).toBeGreaterThan(0);
    expect(b.queryByText(/Card A/)).toBeNull();
    // The other card has no entry: no heading, no list.
    expect(within(blocks()[1]).queryByText('Top transactions')).toBeNull();
  });

  it('shows no Top transactions while the spend is loading or failed', () => {
    mock([FULL], {}, undefined);
    render(<StatementsScreen />);
    expect(screen.queryByText('Top transactions')).toBeNull();
    expect(block().queryByRole('progressbar')).toBeNull();
  });
});

describe('StatementsScreen actions', () => {
  it('opens Mark paid from the menu with the statement, card and what is left', async () => {
    mock([FULL]);
    render(<StatementsScreen />);
    expect(screen.queryByTestId('mark-paid')).toBeNull();
    await user.click(block().getByRole('button', { name: 'More actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Mark paid' }));
    expect(screen.getByTestId('mark-paid')).toHaveTextContent('st-full|Acme Gold|11345.67');
  });

  it('has no Mark paid for a paid bill, but still Edit details', async () => {
    mock([bill({ status: 'PAID' })]);
    render(<StatementsScreen />);
    await user.click(block().getByRole('button', { name: 'More actions' }));
    expect(screen.queryByRole('menuitem', { name: 'Mark paid' })).toBeNull();
    expect(screen.getByRole('menuitem', { name: 'Edit details' })).toBeInTheDocument();
  });

  it('opens Edit details from the menu with the bill values', async () => {
    mock([FULL]);
    render(<StatementsScreen />);
    await user.click(block().getByRole('button', { name: 'More actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Edit details' }));
    const dialog = screen.getByTestId('edit-details');
    expect(dialog).toHaveTextContent('st-full|Statement · 4 Oct 26|');
    expect(dialog).toHaveTextContent(
      '{"periodStart":"2026-09-05","periodEnd":"2026-10-04","dueDate":"2026-10-24","totalDue":12345.67,"minimumDue":617.28}',
    );
  });
});

describe('StatementsScreen spend', () => {
  it('keeps Spend by category and the page-wide Largest transactions under the blocks', () => {
    mock([FULL], {}, spendSummary({ largestByStatement: [{ statementId: 'st-full', transactions: [spendTx()] }] }));
    render(<StatementsScreen />);
    const spend = screen.getByTestId('statements-spend');
    expect(blocks()[0].compareDocumentPosition(spend) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(spend).getByText('Spend by category')).toBeInTheDocument();
    expect(within(spend).getByText('Largest transactions')).toBeInTheDocument();
  });

  it('shows categories and the largest transactions when there are debits', () => {
    mock([FULL], {}, spendSummary());
    render(<StatementsScreen />);
    const spend = within(screen.getByTestId('statements-spend'));
    expect(spend.getByText('Spend by category')).toBeInTheDocument();
    expect(
      spend.getByText('Debits on these statements, leaving out transfers, card payments and excluded transactions.'),
    ).toBeInTheDocument();
    expect(spend.getAllByText('Food').length).toBeGreaterThan(0);
    expect(spend.getAllByText('Uncategorised').length).toBeGreaterThan(0);
    expect(spend.getAllByText('₹2,000').length).toBeGreaterThan(0);
    expect(spend.getAllByText('67%').length).toBeGreaterThan(0);
    expect(spend.getByText('Largest transactions')).toBeInTheDocument();
    expect(spend.getByText('Grocery Mart')).toBeInTheDocument();
    expect(spend.getByText('Card A · 3 Oct')).toBeInTheDocument();
    expect(spend.getByText('₹1,500.50')).toBeInTheDocument();
    expect(spend.queryByRole('link')).toBeNull();
  });

  it('leaves the section out when there are no debits or no spend yet', () => {
    mock([FULL], {}, spendSummary({ transactionCount: 0, categories: [], largest: [], totalSpend: 0 }));
    const { unmount } = render(<StatementsScreen />);
    expect(screen.queryByText('Spend by category')).toBeNull();
    unmount();
    mock([FULL], {}, undefined);
    render(<StatementsScreen />);
    expect(screen.queryByText('Spend by category')).toBeNull();
  });

  it('leaves out the largest list when there are none', () => {
    mock([FULL], {}, spendSummary({ largest: [] }));
    render(<StatementsScreen />);
    expect(screen.getByText('Spend by category')).toBeInTheDocument();
    expect(screen.queryByText('Largest transactions')).toBeNull();
  });

  it('falls back to the category name when a transaction has no description', () => {
    const base = spendSummary();
    mock([FULL], {}, spendSummary({ largest: [{ ...base.largest[0], description: null }] }));
    render(<StatementsScreen />);
    const spend = within(screen.getByTestId('statements-spend'));
    expect(spend.getAllByText('Food').length).toBeGreaterThan(1);
  });
});
