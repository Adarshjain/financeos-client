import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('./DeleteStatementDialog', () => ({ DeleteStatementDialog: () => <div data-testid="delete-dialog" /> }));
vi.mock('./MoveStatementDialog', () => ({ MoveStatementDialog: () => <div data-testid="move-dialog" /> }));
vi.mock('./EditDetailsDialog', () => ({ EditDetailsDialog: () => <div data-testid="edit-dialog" /> }));

import { buildDetailModel, type StatementDetailData } from './detailModel';
import { StatementDetailCard } from './StatementDetailCard';

const detail = (over: Partial<StatementDetailData> = {}): StatementDetailData =>
  ({
    missingDetails: [],
    id: 's1',
    createdAt: '2026-10-13T08:00:00Z',
    source: 'file_upload',
    sourceRef: 'wallet.csv',
    periodStart: '2026-10-01',
    periodEnd: '2026-10-05',
    openingBalance: null,
    closingBalance: null,
    transactionCount: 1,
    lines: [{ transactionId: 't1', date: '2026-10-02', description: 'Coffee Shop', amount: 120, type: 'DEBIT', origin: 'created' }],
    ...over,
  }) as StatementDetailData;

async function openMenu(model: ReturnType<typeof buildDetailModel>) {
  const user = userEvent.setup();
  render(<StatementDetailCard accountId="w1" fy="2026" model={model} />);
  await user.click(screen.getByRole('button', { name: 'More actions' }));
}

describe('StatementDetailCard', () => {
  it('offers only Delete for a wallet table import: no move, no edit, no move dialog', async () => {
    await openMenu(buildDetailModel(detail({ statementType: 'TABLE_IMPORT' }), null, false));
    expect(screen.getByRole('menuitem', { name: 'Delete statement' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Move to another account' })).toBeNull();
    expect(screen.queryByRole('menuitem', { name: 'Edit details' })).toBeNull();
    expect(screen.queryByTestId('move-dialog')).toBeNull();
    expect(screen.getByTestId('delete-dialog')).toBeInTheDocument();
    expect(screen.getByText('Coffee Shop')).toBeInTheDocument();
  });

  it('keeps Move and Delete for a bank statement', async () => {
    await openMenu(buildDetailModel(detail({ statementType: 'BANK_STATEMENT' }), null, false));
    expect(screen.getByRole('menuitem', { name: 'Move to another account' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Delete statement' })).toBeInTheDocument();
    expect(screen.getByTestId('move-dialog')).toBeInTheDocument();
  });
});
