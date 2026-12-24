import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import type { ChatTableBlock } from './chat.types';
import { ChatAnswer } from './ChatAnswer';
import { ChatTableCard } from './ChatTableCard';

// Records the column sizes the card hands to the real DataTable.
const sized = vi.hoisted(() => ({ columns: [] as { id?: string; meta?: { size?: string; grow?: number } }[] }));
vi.mock('@/components/ds/DataTable/DataTable', async (orig) => {
  const real = await orig<typeof import('@/components/ds/DataTable/DataTable')>();
  return {
    ...real,
    DataTable: (props: React.ComponentProps<typeof real.DataTable>) => {
      sized.columns = props.columns as typeof sized.columns;
      return <real.DataTable {...props} />;
    },
  };
});
vi.mock('@/components/organisms/Chart/Chart', () => ({ Chart: () => <div>chart</div> }));

const table: ChatTableBlock = {
  title: 'Alpha Card',
  columns: [
    { key: 'd', label: 'Description', subKey: 'd__sub' },
    { key: 'a', label: 'Amount', align: 'right', format: 'inr' },
  ],
  rows: [
    { d: 'ALPHA STORE', d__sub: '12 Dec 2026 · Alpha Card', a: 5000 },
    { d: 'BETA STORE', a: 2000 },
  ],
};

const cellOf = (text: string) => screen.getByText(text).closest('[role="cell"]') as HTMLElement;
const rowOf = (text: string) => screen.getByText(text).closest('[data-ds-row]') as HTMLElement;
const phoneLineOf = (text: string) => rowOf(text).querySelector('div.desk\\:hidden.row-start-2');

describe('ChatTableCard', () => {
  it('shows the second line under a cell only for rows that have one', () => {
    render(<ChatTableCard table={table} />);
    const sub = screen.getByText('12 Dec 2026 · Alpha Card', { selector: '[role="cell"] *' });
    expect(cellOf('ALPHA STORE')).toContainElement(sub);
    expect(sub).toHaveClass('text-caption', 'text-ink-3', 'max-desk:hidden');
    expect(cellOf('BETA STORE').textContent).toBe('BETA STORE');
  });

  it('wraps cells instead of cutting them', () => {
    render(<ChatTableCard table={table} />);
    for (const text of ['ALPHA STORE', 'BETA STORE', '₹5,000']) {
      expect(screen.getByText(text)).not.toHaveClass('truncate');
      expect(cellOf(text)).not.toHaveClass('truncate');
      expect(cellOf(text)).toHaveClass('whitespace-normal');
    }
  });

  it('keeps the amount on the right', () => {
    render(<ChatTableCard table={table} />);
    expect(cellOf('₹5,000')).toHaveClass('text-end');
  });

  it('starts the phone line with the main column second line', () => {
    render(<ChatTableCard table={{ ...table, columns: [...table.columns, { key: 'm', label: 'Mode' }], rows: table.rows.map((r) => ({ ...r, m: 'UPI' })) }} />);
    expect(phoneLineOf('ALPHA STORE')?.textContent).toBe('12 Dec 2026 · Alpha Card · Mode UPI');
    expect(phoneLineOf('BETA STORE')?.textContent).toBe('Mode UPI');
  });

  it('keeps the second line of a column that is hidden on phone', () => {
    render(
      <ChatTableCard
        table={{
          ...table,
          columns: [...table.columns, { key: 'm', label: 'Mode', subKey: 'm__sub' }],
          rows: [{ ...table.rows[0], m: 'UPI', m__sub: 'Ref 1' }, { ...table.rows[1], m: 'NEFT' }],
        }}
      />,
    );
    expect(phoneLineOf('ALPHA STORE')?.textContent).toBe('12 Dec 2026 · Alpha Card · Mode UPI · Ref 1');
    expect(phoneLineOf('BETA STORE')?.textContent).toBe('Mode NEFT');
  });

  it('wraps a long title instead of cutting it', () => {
    render(<ChatTableCard table={table} />);
    const title = screen.getByText('Alpha Card', { selector: '.text-heading' });
    expect(title).not.toHaveClass('truncate');
    expect(title).toHaveClass('break-words');
  });

  it('copies the second line in its own details column', () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    render(<ChatTableCard table={table} />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy table' }));
    expect(writeText).toHaveBeenCalledWith(
      'Description\tDescription details\tAmount\nALPHA STORE\t12 Dec 2026 · Alpha Card\t₹5,000\nBETA STORE\t\t₹2,000',
    );
  });

  it('draws every table of an answer in order with its own title', () => {
    const titles = Array.from({ length: 20 }, (_, i) => `Card ${i + 1}`);
    render(
      <ChatAnswer
        record={{ kind: 'assistant', id: 'a', status: 'COMPLETE', steps: [], answer: 'Done.', blocks: { tables: titles.map((title) => ({ ...table, title })) } }}
        conversationId="c1"
        last
        busy={false}
        onSend={vi.fn()}
        onAskAgain={vi.fn()}
      />,
    );
    expect(screen.getAllByText(/^Card \d+$/).map((e) => e.textContent)).toEqual(titles);
  });
});

describe('ChatTableCard column sizes', () => {
  const sizes = () => sized.columns.map((c) => [c.id, c.meta?.size, c.meta?.grow]);

  it('gives the description the free width and lets the amount fit', () => {
    render(<ChatTableCard table={table} />);
    expect(sizes()).toEqual([
      ['d', 'fill', 1],
      ['a', 'md', undefined],
    ]);
  });

  it('shares the free width among long text columns in a wide table', () => {
    const keys = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8'];
    const row = { c1: 'Rent', c2: 'A long description of a purchase at ALPHA STORE', c3: 'UPI', c4: 'Groceries and food', c5: 'DEBIT', c6: 'ok', c7: 'Alpha', c8: 123456789012345 };
    render(<ChatTableCard table={{ columns: keys.map((key) => ({ key, label: key, ...(key === 'c8' ? { format: 'number' as const } : {}) })), rows: [row] }} />);
    expect(sizes()).toEqual([
      ['c1', 'fill', 1],
      ['c2', 'fill', 2],
      ['c3', 'md', undefined],
      ['c4', 'fill', 1],
      ['c5', 'md', undefined],
      ['c6', 'md', undefined],
      ['c7', 'md', undefined],
      ['c8', 'md', undefined],
    ]);
  });

  it('counts the second line when sizing a column', () => {
    render(
      <ChatTableCard
        table={{
          columns: [
            { key: 'a', label: 'A' },
            { key: 'b', label: 'B', subKey: 'b__sub' },
          ],
          rows: [{ a: 'x', b: 'y', b__sub: '12 Dec 2026 · Alpha Card' }],
        }}
      />,
    );
    expect(sizes()[1]).toEqual(['b', 'fill', 1]);
  });
});
