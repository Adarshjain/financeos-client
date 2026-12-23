import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it } from 'vitest';

import { ChatStepResultTable } from './ChatStepResultTable';

const result = {
  columns: ['Merchant', 'Total', 'Month'],
  rows: [
    ['Swiggy', '5,000', 'Nov'],
    ['Amazon', '12000.50', '2026-11'],
  ],
  totalRows: 2,
  truncated: false,
};

describe('ChatStepResultTable', () => {
  it('shows the headers and the cells exactly as sent', () => {
    render(<ChatStepResultTable result={result} />);
    expect(screen.getByText('Merchant')).toBeInTheDocument();
    expect(screen.getByText('Month')).toBeInTheDocument();
    expect(screen.getAllByText('12000.50').length).toBeGreaterThan(0);
    expect(screen.getAllByText('2026-11').length).toBeGreaterThan(0);
  });

  it('adds no caption when nothing was cut', () => {
    render(<ChatStepResultTable result={result} />);
    expect(screen.queryByText(/Showing/)).toBeNull();
  });

  it('says how many rows are shown when truncated', () => {
    render(<ChatStepResultTable result={{ ...result, totalRows: 1500, truncated: true }} />);
    expect(screen.getByText('Showing 2 of 1,500 rows')).toBeInTheDocument();
  });

  it('draws a single-column scalar result', () => {
    render(<ChatStepResultTable result={{ columns: ['value'], rows: [['42']], totalRows: 1, truncated: false }} />);
    expect(screen.getByText('value')).toBeInTheDocument();
    expect(screen.getAllByText('42').length).toBeGreaterThan(0);
  });

  describe('column limit', () => {
    const wide = (n: number) => ({
      columns: Array.from({ length: n }, (_, i) => `col${i}`),
      rows: [Array.from({ length: n }, (_, i) => `v${i}`)],
      totalRows: 1,
      truncated: false,
    });

    it('keeps the table at the limit', () => {
      render(<ChatStepResultTable result={wide(5)} />);
      expect(screen.getByRole('table')).toBeInTheDocument();
    });

    it('draws a list one column above the limit, first value as title and the rest as name value', () => {
      render(<ChatStepResultTable result={wide(6)} />);
      expect(screen.queryByRole('table')).toBeNull();
      expect(screen.getByText('v0')).toBeInTheDocument();
      expect(screen.getByText('col1 v1 · col2 v2 · col3 v3 · col4 v4 · col5 v5')).toBeInTheDocument();
    });

    it('shows the caption in the list form', () => {
      render(<ChatStepResultTable result={{ ...wide(6), totalRows: 99, truncated: true }} />);
      expect(screen.getByText('Showing 1 of 99 rows')).toBeInTheDocument();
    });

    it('shows the caption in the table form', () => {
      render(<ChatStepResultTable result={{ ...wide(5), totalRows: 99, truncated: true }} />);
      expect(screen.getByText('Showing 1 of 99 rows')).toBeInTheDocument();
    });

    it('tolerates rows shorter than the column list in both forms', () => {
      render(<ChatStepResultTable result={{ ...wide(6), rows: [['only']] }} />);
      expect(screen.getByText('only')).toBeInTheDocument();
      expect(screen.queryByText(/col1/)).toBeNull();
      render(<ChatStepResultTable result={{ ...wide(3), rows: [['solo']] }} />);
      expect(screen.getAllByText('solo').length).toBeGreaterThan(0);
    });
  });

  describe('sub line and header length', () => {
    it('gives the table form a phone sub line of name value pairs', () => {
      render(<ChatStepResultTable result={{ ...result, columns: ['col0', 'col1', 'col2'], rows: [['v0', 'v1', 'v2']] }} />);
      expect(screen.getByText('col1 v1 · col2 v2')).toBeInTheDocument();
    });

    it('has no sub line and no stray separator for one column', () => {
      render(<ChatStepResultTable result={{ columns: ['value'], rows: [['42']], totalRows: 1, truncated: false }} />);
      expect(screen.queryByText(/·/)).toBeNull();
    });

    it('skips a column the row has no cell for', () => {
      render(
        <ChatStepResultTable
          result={{ columns: ['a', 'b', 'c', 'd'], rows: [['v0', 'v1']], totalRows: 1, truncated: false }}
        />,
      );
      expect(screen.getByText('b v1')).toBeInTheDocument();
      expect(screen.queryByText(/c /)).toBeNull();
    });

    it('keeps the table when five names fit the header limit', () => {
      const columns = Array.from({ length: 5 }, (_, i) => `name${i}`.padEnd(12, 'x'));
      render(<ChatStepResultTable result={{ columns, rows: [columns.map(() => '1')], totalRows: 1, truncated: false }} />);
      expect(screen.getByRole('table')).toBeInTheDocument();
    });

    it('draws a list when five names are over the header limit', () => {
      const columns = Array.from({ length: 5 }, (_, i) => `name${i}`.padEnd(13, 'x'));
      render(<ChatStepResultTable result={{ columns, rows: [columns.map(() => '1')], totalRows: 1, truncated: false }} />);
      expect(screen.queryByRole('table')).toBeNull();
    });
  });
});
