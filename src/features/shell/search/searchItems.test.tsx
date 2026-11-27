import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { ConcealProvider } from '@/components/ds/Conceal/Conceal';
import { pinClock } from '@/test/pinClock';

import { EMPTY_SEARCH_RESULT, type GlobalSearchResult } from './searchApi';
import { buildSearchGroups, type SearchAction, searchHint, type SearchPage } from './searchItems';

pinClock();

const pages: SearchPage[] = [
  { id: 'accounts', label: 'Accounts', icon: 'wallet', href: '/accounts' },
  { id: 'reports', label: 'Reports', icon: 'chart-bar', href: '/reports' },
];
const quick = vi.fn();
const actions: SearchAction[] = [
  { id: 'transaction', label: 'Transaction', icon: 'add', onSelect: quick },
  { id: 'import', label: 'Import', icon: 'upload', onSelect: vi.fn() },
];

const result: GlobalSearchResult = {
  accounts: [
    { id: 'a1', name: 'HDFC Regalia Gold', bank: 'HDFC', type: 'CREDIT_CARD', last4: '7741' },
    { id: 'a2', name: 'Cash wallet', bank: null, type: 'CASH', last4: null },
  ],
  transactions: [
    { id: 't1', date: '2026-09-09', description: 'Croma Electronics', accountId: 'a1', accountName: 'HDFC', amount: -24990 },
    { id: 't2', date: '2026-09-18', description: 'Croma refund', accountId: 'a1', accountName: 'HDFC', amount: 46800 },
  ],
  holdings: [
    { instrumentId: 'i1', name: 'Infosys', symbol: 'INFY' },
    { instrumentId: 'i2', name: 'Gold fund', symbol: null },
  ],
  people: [{ id: 'p1', name: 'Rahul' }],
  loans: [
    { id: 'l1', name: 'Home loan', lender: 'SBI' },
    { id: 'l2', name: 'Car loan', lender: null },
  ],
  reports: [{ id: 'r1', name: 'PhonePe 10%', type: 'KPI' }],
  dashboards: [{ id: 'd1', name: 'Home', isDefault: true }],
  categories: [],
  rules: [],
  retirement: [],
  upcoming: [],
  tags: [],
};

const addOn = vi.fn();
const markPaid = vi.fn();
const build = (query: string, res: GlobalSearchResult | null = result, go = vi.fn()) => ({
  groups: buildSearchGroups({ query, result: res, pages, actions, go, onAddTransaction: addOn, onMarkBillPaid: markPaid }),
  go,
});
const ids = (groups: ReturnType<typeof build>['groups']) => groups.filter((g) => g.items.length).map((g) => g.id);
const group = (groups: ReturnType<typeof build>['groups'], id: string) => groups.find((g) => g.id === id)!;

describe('buildSearchGroups', () => {
  it('orders the groups Accounts, Actions, Transactions, Holdings, EPF & NPS, Lending, Loans, Upcoming, Reports, Dashboards, Tags, Pages, Ask', () => {
    const { groups } = build('Transaction');
    expect(groups.map((g) => g.id)).toEqual([
      'accounts', 'actions', 'transactions', 'holdings', 'retirement', 'lending', 'loans', 'upcoming', 'reports', 'dashboards',
      'categories', 'rules', 'tags', 'pages', 'ask',
    ]);
    expect(ids(groups)).toEqual([
      'accounts', 'actions', 'transactions', 'holdings', 'lending', 'loans', 'reports', 'dashboards', 'ask',
    ]);
    expect(group(groups, 'retirement').label).toBe('EPF & NPS');
  });

  it('shows nothing for empty or blank text', () => {
    expect(ids(build('').groups)).toEqual([]);
    expect(ids(build('   ').groups)).toEqual([]);
  });

  it('filters Pages and Actions from the first character, case-insensitively', () => {
    const { groups } = build('Rep', null);
    expect(group(groups, 'pages').items.map((i) => i.title)).toEqual(['Reports']);
    expect(group(groups, 'actions').items.map((i) => i.title)).toEqual([]);
    expect(group(build('i', null).groups, 'actions').items.map((i) => i.title)).toEqual(['Transaction', 'Import']);
    expect(group(build('p', null).groups, 'actions').items.map((i) => i.title)).toEqual(['Import']);
    const two = build('im', null).groups;
    expect(group(two, 'actions').items.map((i) => i.title)).toEqual(['Import']);
  });

  it('shows server groups only from 2 characters', () => {
    expect(ids(build('c').groups)).not.toContain('accounts');
    expect(ids(build('cr').groups)).toContain('accounts');
  });

  it('shows no server group before an answer arrives, but keeps Pages, Actions and Ask', () => {
    const { groups } = build('acc', null);
    expect(ids(groups)).toEqual(['pages', 'ask']);
    expect(build('acc', EMPTY_SEARCH_RESULT).groups.filter((g) => g.items.length).map((g) => g.id)).toEqual(['pages', 'ask']);
  });

  it('writes the row titles like the board, leaving out a null last4, lender or symbol', () => {
    const { groups } = build('Home');
    expect(group(groups, 'accounts').items.map((i) => i.title)).toEqual(['HDFC Regalia Gold · ••7741', 'Cash wallet']);
    expect(group(groups, 'transactions').items.slice(0, 2).map((i) => i.title)).toEqual([
      'Croma Electronics · 9 Sep',
      'Croma refund · 18 Sep',
    ]);
    expect(group(groups, 'holdings').items.map((i) => i.title)).toEqual(['Infosys · INFY', 'Gold fund']);
    expect(group(groups, 'lending').items.map((i) => i.title)).toEqual(['Rahul']);
    expect(group(groups, 'loans').items.map((i) => i.title)).toEqual(['Home loan · SBI', 'Car loan']);
    expect(group(groups, 'reports').items.map((i) => i.title)).toEqual(['PhonePe 10%']);
    expect(group(groups, 'dashboards').items.map((i) => i.title)).toEqual(['Home']);
    expect(group(groups, 'ask').items.map((i) => i.title)).toEqual(['Ask: Home']);
  });

  describe('categories and rules', () => {
    const extra: GlobalSearchResult = {
      ...result,
      categories: [
        { key: 'food', name: 'Food', parentName: null },
        { key: 'food.groceries', name: 'Groceries', parentName: 'Food' },
      ],
      rules: [{ id: 'ru1', matchText: 'BIGBASKET', categoryName: 'Groceries' }],
    };

    it('lists them after Dashboards with parent and target as secondary text', () => {
      const { groups } = build('Gro', extra);
      expect(groups.map((g) => g.id).slice(-6)).toEqual(['dashboards', 'categories', 'rules', 'tags', 'pages', 'ask']);
      expect(group(groups, 'categories').items.map((i) => i.title)).toEqual(['Food', 'Groceries · Food']);
      expect(group(groups, 'rules').items.map((i) => i.title)).toEqual(['BIGBASKET → Groceries']);
    });

    it('opens Transactions on the category or sub-category filter, and the Rules page', () => {
      const { groups, go } = build('Gro', extra);
      group(groups, 'categories').items[0].onSelect();
      group(groups, 'categories').items[1].onSelect();
      group(groups, 'rules').items[0].onSelect();
      expect(go.mock.calls.map((c) => c[0])).toEqual([
        '/transactions?category=food',
        '/transactions?subcategory=food.groceries',
        '/transactions/tags',
      ]);
    });
  });

  it('opens each result on its own page', () => {
    const { groups, go } = build('Acc');
    const pick = (g: string, n = 0) => group(groups, g).items[n].onSelect();
    pick('accounts');
    pick('holdings');
    pick('lending');
    pick('loans');
    pick('reports');
    pick('dashboards');
    pick('pages', 0);
    pick('ask');
    expect(go.mock.calls.map((c) => c[0])).toEqual([
      '/accounts/a1',
      '/investments/i1',
      '/lending/p1',
      '/loans/l1',
      '/reports/r1',
      '/dashboards/d1',
      '/accounts',
      '/chat?q=Acc',
    ]);
  });

  it('opens a transaction through the Transactions page deep link', () => {
    const { groups, go } = build('Croma');
    group(groups, 'transactions').items[0].onSelect();
    expect(go).toHaveBeenCalledWith('/transactions?txn=t1');
  });

  it('ends the transactions with "See all matching transactions" for the typed text', () => {
    const { groups, go } = build('  Croma ');
    const items = group(groups, 'transactions').items;
    expect(items).toHaveLength(3);
    expect(items[2].title).toBe('See all matching transactions');
    items[2].onSelect();
    expect(go).toHaveBeenCalledWith('/transactions?q=Croma');
  });

  it('has no See all row when no transaction matches', () => {
    const { groups } = build('Croma', { ...result, transactions: [] });
    expect(group(groups, 'transactions').items).toEqual([]);
  });

  it('does not run a disabled action', () => {
    const groups = buildSearchGroups({
      query: 'imp',
      result: null,
      pages,
      actions: [{ id: 'import', label: 'Import', icon: 'upload', disabled: true, onSelect: vi.fn() }],
      go: vi.fn(),
      onAddTransaction: vi.fn(),
      onMarkBillPaid: vi.fn(),
    });
    expect(group(groups, 'actions').items[0].disabled).toBe(true);
  });

  it('runs an action instead of navigating', () => {
    const { groups, go } = build('Transaction');
    group(groups, 'actions').items.find((i) => i.title === 'Transaction')!.onSelect();
    expect(quick).toHaveBeenCalled();
    expect(go).not.toHaveBeenCalled();
  });

  describe('transaction amounts', () => {
    const amounts = (concealed: boolean) => {
      const items = group(build('Croma').groups, 'transactions').items;
      render(
        <ConcealProvider concealed={concealed}>
          {items.slice(0, 2).map((i) => (
            <div key={i.id}>{i.row?.({ active: false })}</div>
          ))}
        </ConcealProvider>,
      );
    };

    it('shows a debit as ₹24,990 and a credit as +₹46,800 in the money-in tone', () => {
      amounts(false);
      expect(screen.getByText('24,990.00').closest('[role="cell"]')).toHaveClass('text-ink');
      expect(screen.getByText('+46,800.00').closest('[role="cell"]')).toHaveClass('text-positive');
    });

    it('shows ₹ — in ink for both while amounts are hidden', () => {
      amounts(true);
      const hidden = screen.getAllByText('₹ —');
      expect(hidden).toHaveLength(2);
      hidden.forEach((h) => expect(h).toHaveClass('text-ink'));
      expect(screen.queryByText('24,990.00')).toBeNull();
    });
  });

  describe('account actions', () => {
    const titles = (groups: ReturnType<typeof build>['groups']) => group(groups, 'actions').items.map((i) => i.title);

    it('puts the first matched account\'s actions before the filtered Quick add ones', () => {
      expect(titles(build('Tran').groups)).toEqual([
        'Add transaction on HDFC Regalia Gold',
        'Upload a HDFC Regalia Gold statement',
        'Transaction',
      ]);
    });

    it('adds a transaction on that account and opens the account\'s import page for a statement', () => {
      const { groups, go } = build('Tran');
      const [add, upload] = group(groups, 'actions').items;
      add.onSelect();
      expect(addOn).toHaveBeenCalledWith('a1');
      upload.onSelect();
      expect(go).toHaveBeenCalledWith('/transactions/import?account=a1');
    });

    it('offers a file upload for a wallet too (its Excel or CSV import)', () => {
      const cash = { ...result, accounts: [{ id: 'c1', name: 'Cash wallet', bank: null, type: 'GENERIC', last4: null }] };
      expect(titles(build('Cash', cash).groups)).toEqual(['Add transaction on Cash wallet', 'Upload a Cash wallet statement']);
    });

    it('offers no statement upload for an account type without statements', () => {
      const broker = { ...result, accounts: [{ id: 'c1', name: 'Cash broker', bank: null, type: 'BROKER', last4: null }] };
      expect(titles(build('Cash', broker).groups)).toEqual(['Add transaction on Cash broker']);
    });

    it('reads a bank account type in either case', () => {
      const bank = { ...result, accounts: [{ id: 'b1', name: 'Savings', bank: 'HDFC', type: 'BANK_ACCOUNT', last4: null }] };
      expect(titles(build('Sav', bank).groups)).toContain('Upload a Savings statement');
    });

    it('has none without a matched account or under 2 characters', () => {
      expect(titles(build('Tran', { ...result, accounts: [] }).groups)).toEqual(['Transaction']);
      expect(titles(build('T').groups)).toEqual(['Transaction', 'Import']);
    });
  });

  describe('hint', () => {
    it('nudges for 1 character only', () => {
      expect(searchHint('')).toBeUndefined();
      expect(searchHint(' a ')).toBe('Type 2 or more characters to search accounts, transactions and more');
      expect(searchHint('ab')).toBeUndefined();
    });
  });

  describe('Mark paid and the amount owed', () => {
    const card = {
      ...result.accounts[0],
      openBill: { statementId: 's1', remainingAmount: 44319, paymentDueDate: '2026-10-30' },
    };
    const withBill = { ...result, accounts: [card] };
    const titles = (groups: ReturnType<typeof build>['groups']) => group(groups, 'actions').items.map((i) => i.title);

    it('adds "Mark <name> bill paid" after the upload, only when the card has an unpaid bill', () => {
      expect(titles(build('Tran', withBill).groups)).toEqual([
        'Add transaction on HDFC Regalia Gold',
        'Upload a HDFC Regalia Gold statement',
        'Mark HDFC Regalia Gold bill paid',
        'Transaction',
      ]);
      expect(titles(build('Tran', { ...withBill, accounts: [{ ...card, openBill: null }] }).groups)).not.toContain(
        'Mark HDFC Regalia Gold bill paid',
      );
      expect(titles(build('Tran').groups).join()).not.toContain('bill paid');
    });

    it('opens Mark paid with the statement, the card name and what is left', () => {
      const { groups } = build('Tran', withBill);
      group(groups, 'actions').items.find((i) => i.title === 'Mark HDFC Regalia Gold bill paid')!.onSelect();
      expect(markPaid).toHaveBeenCalledWith({ statementId: 's1', cardName: 'HDFC Regalia Gold', remaining: 44319 });
    });

    it('is for the first matched account only', () => {
      const second = { ...card, id: 'a9', name: 'Axis Magnus', openBill: { ...card.openBill, statementId: 's2' } };
      const groups = build('Tran', { ...result, accounts: [{ ...result.accounts[0] }, second] }).groups;
      expect(titles(groups).join()).not.toContain('Magnus');
    });

    it('shows the amount owed as the account row trailing, or nothing without a bill', () => {
      const items = group(build('Tran', { ...withBill, accounts: [card, result.accounts[1]] }).groups, 'accounts').items;
      render(<p>{items[0].trailing}</p>);
      expect(screen.getByText('You owe ₹44,319')).toHaveClass('text-ink');
      expect(items[1].trailing).toBeUndefined();
    });

    it('hides the amount while amounts are hidden', () => {
      const items = group(build('Tran', withBill).groups, 'accounts').items;
      render(<ConcealProvider concealed>{items[0].trailing}</ConcealProvider>);
      expect(screen.getByText('You owe ₹ —')).toBeInTheDocument();
      expect(screen.queryByText(/44,319/)).toBeNull();
    });
  });

  describe('retirement, upcoming and tags', () => {
    const more: GlobalSearchResult = {
      ...EMPTY_SEARCH_RESULT,
      retirement: [
        { kind: 'EPF', accountId: null, title: 'EPF', subtitle: 'Northwind Labs', pranLast4: null, holderName: null, matchedScheme: null },
        { kind: 'NPS', accountId: 'n1', title: 'NPS', subtitle: null, pranLast4: '7731', holderName: null, matchedScheme: 'Zq Equity Fund' },
        { kind: 'NPS', accountId: 'n2', title: 'NPS Vatsalya', subtitle: null, pranLast4: '5208', holderName: 'Aarav', matchedScheme: null },
        { kind: 'NPS', accountId: 'n3', title: 'NPS', subtitle: null, pranLast4: null, holderName: null, matchedScheme: null },
      ],
      upcoming: [
        { id: 'u1', name: 'Netflix', nextDueOn: '2026-11-14', amount: 649, kind: 'SUBSCRIPTION' },
        { id: 'u2', name: 'Bajaj Finserv', nextDueOn: '2026-11-05', amount: 12500, kind: 'EMI' },
        { id: 'u3', name: 'Society maintenance', nextDueOn: '2026-12-01', amount: 3200, kind: 'OTHER' },
      ],
      tags: [
        { id: 'g1', name: 'Goa trip', transactionCount: 1 },
        { id: 'g2', name: 'Wedding', transactionCount: 1240 },
      ],
    };
    const titlesOf = (id: string) => group(build('zz', more).groups, id).items.map((i) => i.title);

    it('writes retirement rows with the employer, PRAN tail and the matched scheme or child', () => {
      expect(titlesOf('retirement')).toEqual([
        'EPF · Northwind Labs',
        'NPS · PRAN ••7731 · Zq Equity Fund',
        'NPS Vatsalya · PRAN ••5208 · For Aarav',
        'NPS',
      ]);
    });

    it('opens EPF on the EPF screen and each NPS hit on its account', () => {
      const { groups, go } = build('zz', more);
      group(groups, 'retirement').items.forEach((i) => i.onSelect());
      expect(go.mock.calls.map((c) => c[0])).toEqual([
        '/investments/epf',
        '/investments/nps?account=n1',
        '/investments/nps?account=n2',
        '/investments/nps?account=n3',
      ]);
    });

    it('writes upcoming rows with the kind and due date, the amount on the right, and opens Upcoming', () => {
      expect(titlesOf('upcoming')).toEqual([
        'Netflix · Subscription · due 14 Nov',
        'Bajaj Finserv · EMI · due 5 Nov',
        'Society maintenance · Regular payment · due 1 Dec',
      ]);
      const { groups, go } = build('zz', more);
      const items = group(groups, 'upcoming').items;
      render(<p>{items[1].trailing}</p>);
      expect(screen.getByText('₹12,500')).toBeInTheDocument();
      items[0].onSelect();
      expect(go).toHaveBeenCalledWith('/upcoming');
    });

    it('writes tag rows with their transaction count and opens Transactions filtered to the tag over all time', () => {
      const { groups, go } = build('zz', more);
      const items = group(groups, 'tags').items;
      expect(items.map((i) => i.title)).toEqual(['Goa trip', 'Wedding']);
      render(<p>{items[0].trailing}{items[1].trailing}</p>);
      expect(screen.getByText('1 transaction')).toBeInTheDocument();
      expect(screen.getByText('1,240 transactions')).toBeInTheDocument();
      items[1].onSelect();
      const url = new URL(go.mock.calls[0][0], 'https://x');
      expect(url.pathname).toBe('/transactions');
      expect(url.searchParams.getAll('tag')).toEqual(['g2']);
    });

    it('shows none of them below 2 characters', () => {
      const groups = build('z', more).groups;
      for (const id of ['retirement', 'upcoming', 'tags']) expect(group(groups, id).items).toHaveLength(0);
    });
  });
});
