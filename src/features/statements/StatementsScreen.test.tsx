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

import { bill, spendSummary } from './statementsFixtures';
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

  it('shows every figure of a full bill with paise on single amounts', () => {
    mock([FULL]);
    render(<StatementsScreen />);
    const b = block();
    expect(b.getByText('Acme Gold')).toBeInTheDocument();
    expect(b.getByRole('link', { name: 'View statements' })).toHaveAttribute('href', '/accounts/acc-full/statements');
    expect(b.getByText('••4321')).toBeInTheDocument();
    expect(b.getByText('Due', { exact: true })).toBeInTheDocument();
    expect(b.getByText('Period 5 Sep 26 to 4 Oct 26')).toBeInTheDocument();
    expect(b.getByText('24')).toBeInTheDocument();
    expect(b.getByText('OCT')).toBeInTheDocument();
    expect(b.getByText('Total due')).toBeInTheDocument();
    expect(b.getByText('₹12,345.67')).toBeInTheDocument();
    expect(b.getByText('Minimum due')).toBeInTheDocument();
    expect(b.getByText('₹617.28')).toBeInTheDocument();
    expect(b.getByText('Paid')).toBeInTheDocument();
    expect(b.getByText('₹1,000.00')).toBeInTheDocument();
    expect(b.getByText('Remaining')).toBeInTheDocument();
    expect(b.getByText('₹11,345.67')).toBeInTheDocument();
    expect(b.getByText('Due in 5 days')).toBeInTheDocument();
    expect(b.getByText('Purchases')).toBeInTheDocument();
    expect(b.getByText('₹5,000.25')).toBeInTheDocument();
    expect(b.getByText('₹2,000.00 more than the 4 Sep 26 statement')).toBeInTheDocument();
    expect(b.getByText('Payments received')).toBeInTheDocument();
    expect(b.getByText('Interest')).toBeInTheDocument();
    expect(b.getByText('₹100.50')).toBeInTheDocument();
    expect(b.getByText('Fees')).toBeInTheDocument();
    expect(b.getByText('Previous balance')).toBeInTheDocument();
    expect(b.getByText('₹7,000.00')).toBeInTheDocument();
    expect(b.getByText('Available limit')).toBeInTheDocument();
    expect(b.getByText('₹80,000')).toBeInTheDocument();
    expect(b.getByText('Transactions')).toBeInTheDocument();
    expect(b.getByText('14')).toBeInTheDocument();
    expect(b.getByText('20% of ₹1,00,000 used')).toBeInTheDocument();
    expect(b.getByText('Points earned')).toBeInTheDocument();
    expect(b.getByText('1,200')).toBeInTheDocument();
    expect(b.getByText('Points balance')).toBeInTheDocument();
    expect(b.getByText('4,500')).toBeInTheDocument();
    expect(b.getByText('Spent since statement')).toBeInTheDocument();
    expect(b.getByText('₹250.50')).toBeInTheDocument();
    expect(b.getByText('Next statement expected 4 Nov 26')).toBeInTheDocument();
    expect(b.queryByText(/Missing from this statement/)).toBeNull();
  });

  it('hides every figure that is null', () => {
    mock([bill({ accountName: 'Bare', status: 'OPEN', digest: { totalPurchases: 100 } })]);
    render(<StatementsScreen />);
    const b = block();
    expect(b.getByText('Purchases')).toBeInTheDocument();
    for (const label of [
      'Total due',
      'Minimum due',
      'Paid',
      'Remaining',
      'Payments received',
      'Interest',
      'Fees',
      'Previous balance',
      'Available limit',
      'Transactions',
      'Points earned',
      'Points balance',
      'Spent since statement',
    ]) {
      expect(b.queryByText(label)).toBeNull();
    }
    expect(b.queryByRole('progressbar')).toBeNull();
    expect(b.queryByText(/Next statement expected/)).toBeNull();
    expect(b.queryByText('••')).toBeNull();
  });

  it('shows no change line without a previous statement, and leaves out the limit bar when the limit is missing', () => {
    mock([bill({ digest: { totalPurchases: 100, utilizationPct: 10 } })]);
    render(<StatementsScreen />);
    expect(block().queryByText(/than the/)).toBeNull();
    expect(block().queryByRole('progressbar')).toBeNull();
  });

  it.each([
    ['OVERDUE', 'Overdue'],
    ['OPEN', 'Due'],
    ['PARTIAL', 'Partly paid'],
    ['PAID', 'Paid'],
    ['NO_DUE', 'Nothing due'],
    ['DUE_UNKNOWN', 'Due date missing'],
  ] as const)('words %s as %s', (status, word) => {
    mock([bill({ status })]);
    render(<StatementsScreen />);
    expect(block().getAllByText(word).length).toBeGreaterThan(0);
  });

  it('says how late an overdue bill is, and when a paid bill was paid', () => {
    mock([
      bill({ accountName: 'Late', status: 'OVERDUE', paymentDueDate: '2026-10-01', daysUntilDue: -4 }),
      bill({ accountName: 'Done', status: 'PAID', paymentDueDate: '2026-10-01', paidMarkedOn: '2026-09-30' }),
    ]);
    render(<StatementsScreen />);
    expect(block(0).getByText('Overdue by 4 days')).toBeInTheDocument();
    expect(block(1).getByText('Paid on 30 Sep 26')).toBeInTheDocument();
  });

  it('adds a Closed word for a closed card', () => {
    mock([bill({ accountClosedOn: '2026-08-01' }), bill()]);
    render(<StatementsScreen />);
    expect(block(0).getByText('Closed')).toBeInTheDocument();
    expect(block(1).queryByText('Closed')).toBeNull();
  });

  it('renders an awaiting-statement bill as a short block with no due block and no menu', () => {
    mock([
      bill({
        accountName: 'Waiting',
        status: 'AWAITING_STATEMENT',
        statementId: null,
        unbilledAmount: 1200.5,
        nextStatementExpectedOn: '2026-11-04',
        paymentDueDate: '2026-11-20',
        totalAmountDue: 5,
      }),
    ]);
    render(<StatementsScreen />);
    const b = block();
    expect(b.getByText('Waiting')).toBeInTheDocument();
    expect(b.getByRole('link', { name: 'View statements' })).toHaveAttribute('href', expect.stringMatching(/^\/accounts\/.+\/statements$/));
    expect(b.getByText('Awaiting statement')).toBeInTheDocument();
    expect(b.getByText('₹1,200.50')).toBeInTheDocument();
    expect(b.getByText('Next statement expected 4 Nov 26')).toBeInTheDocument();
    expect(b.queryByText('Total due')).toBeNull();
    expect(b.queryByText('Remaining')).toBeNull();
    expect(b.queryByRole('button', { name: 'More actions' })).toBeNull();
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

  it('shows the Fill in banner for missing details and opens Edit details from it', async () => {
    mock([bill({ status: 'DUE_UNKNOWN', statementId: 'st-miss', missingDetails: ['DUE_DATE', 'TOTAL_DUE'] })]);
    render(<StatementsScreen />);
    expect(block().getByText('Missing from this statement: due date, total due.')).toBeInTheDocument();
    await user.click(block().getByRole('button', { name: 'Fill in' }));
    expect(screen.getByTestId('edit-details')).toHaveTextContent('st-miss');
  });

  it('shows no Fill in banner when nothing is missing', () => {
    mock([FULL]);
    render(<StatementsScreen />);
    expect(screen.queryByRole('button', { name: 'Fill in' })).toBeNull();
  });
});

describe('StatementsScreen spend', () => {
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
