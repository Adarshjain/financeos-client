import { fireEvent, screen } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ConcealProvider } from '@/components/ds/Conceal/Conceal';
import { renderWithQuery } from '@/test/renderWithQuery';

import { wrapped } from './wrapped.fixtures';
import { WrappedScreen } from './WrappedScreen';

const router = { push: vi.fn(), refresh: vi.fn(), replace: vi.fn() };
vi.mock('next/navigation', () => ({ usePathname: () => '/reports/wrapped', useRouter: () => router }));

beforeEach(() => vi.clearAllMocks());

const zero = { amount: 0, count: 0 };
const nothing = {
  spend: { total: 0, count: 0, median: 0, average: 0, refunds: 0, net: 0 },
  categories: [],
  biggestPayments: [],
  biggestDays: [],
  accounts: [],
  setAside: [],
  cardBills: zero,
  selfTransfers: zero,
  moneyIn: [],
  moneyInTotal: 0,
};

describe('WrappedScreen', () => {
  it('shows the tabs, the headline and its figures', () => {
    renderWithQuery(<WrappedScreen data={wrapped()} />);
    expect(screen.getByRole('tab', { name: 'Wrapped' })).toHaveAttribute('data-state', 'active');
    expect(screen.getByText('Spending in 2025')).toBeInTheDocument();
    for (const label of ['Payments', 'Median payment', 'Average payment', 'Refunds', 'Net of refunds']) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    expect(screen.getByText('₹3,500')).toBeInTheDocument();
  });

  it('shows every card', () => {
    renderWithQuery(<WrappedScreen data={wrapped()} />);
    for (const title of [
      'Month by month',
      'Where it went',
      'Biggest payments',
      'Biggest days',
      'By weekday',
      'Accounts and cards',
      'Also went out',
      'Money in',
    ]) {
      expect(screen.getByText(title)).toBeInTheDocument();
    }
    expect(screen.getByRole('progressbar', { name: 'Food' })).toHaveAttribute('aria-valuenow', '75');
    expect(screen.getByText('Zxqv Diner')).toBeInTheDocument();
    expect(screen.getByText('18 Jul 25 · Zxqv Bank · Food')).toBeInTheDocument();
    expect(screen.getByText('₹2,000.50')).toBeInTheDocument();
    expect(screen.getByText('Payment')).toBeInTheDocument();
    expect(screen.getByText('Zxqv Card')).toBeInTheDocument();
    expect(screen.getByText('Gifts')).toBeInTheDocument();
    expect(screen.getByText('Card bills paid')).toBeInTheDocument();
    expect(screen.queryByText('Moved between your accounts')).toBeNull();
    expect(screen.getByText('Salary')).toBeInTheDocument();
  });

  it('hides "Also went out" when nothing went out that way', () => {
    renderWithQuery(<WrappedScreen data={wrapped({ setAside: [], cardBills: { amount: 0, count: 0 } })} />);
    expect(screen.queryByText('Also went out')).toBeNull();
  });

  it('shows one message instead of the cards for an empty year', () => {
    renderWithQuery(<WrappedScreen data={wrapped({ year: 2026, years: [], ...nothing })} />);
    expect(screen.getByText('No transactions in 2026')).toBeInTheDocument();
    expect(screen.queryByText('Month by month')).toBeNull();
    expect(screen.getByRole('button', { name: '2026' })).toBeInTheDocument();
  });

  it('shows a year holding only transfers', () => {
    renderWithQuery(<WrappedScreen data={wrapped({ ...nothing, selfTransfers: { amount: 100, count: 1 } })} />);
    expect(screen.getByText('Also went out')).toBeInTheDocument();
    expect(screen.getByText('Moved between your accounts')).toBeInTheDocument();
    expect(screen.queryByText('No transactions in 2025')).toBeNull();
    expect(screen.queryByText('Where it went')).toBeNull();
  });

  it('hides amounts when they are concealed', () => {
    renderWithQuery(
      <ConcealProvider concealed>
        <WrappedScreen data={wrapped()} />
      </ConcealProvider>,
    );
    expect(screen.queryByText('₹3,500')).toBeNull();
    expect(screen.queryByText('₹2,000.50')).toBeNull();
  });

  it('puts the chosen year in the address', () => {
    renderWithQuery(<WrappedScreen data={wrapped()} />);
    fireEvent.click(screen.getByRole('button', { name: '2025' }));
    fireEvent.click(screen.getByRole('option', { name: '2024' }));
    expect(router.replace).toHaveBeenCalledWith('/reports/wrapped?year=2024', { scroll: false });
  });
});
