import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@/lib/api/client';

const post = vi.fn();
const invalidate = vi.fn(() => Promise.resolve());
const toastError = vi.fn();
vi.mock('./tableImportApi', () => ({ postTableImport: (...a: unknown[]) => post(...a) }));
vi.mock('@tanstack/react-query', () => ({ useQueryClient: () => ({ invalidateQueries: invalidate }) }));
vi.mock('@/lib/toastError', () => ({ toastError: (...a: unknown[]) => toastError(...a) }));
vi.mock('@/lib/query/invalidate', () => ({ invalidateMoneyQueries: vi.fn(() => Promise.resolve()) }));

import { TableImportFlow } from './TableImportFlow';
import type { TableMapping, TablePreviewResponse, TableReadResponse } from './tableImportModel';

const mapping: TableMapping = {
  dateColumn: 0,
  dateFormat: 'dd/MM/yyyy',
  descriptionColumns: [1],
  amountMode: 'SIGNED',
  amountColumn: 2,
  debitColumn: null,
  creditColumn: null,
  typeColumn: null,
  balanceColumn: null,
  statusColumn: null,
};

const readResponse = (over: Partial<TableReadResponse> = {}): TableReadResponse =>
  ({
    fileName: 'wallet.csv',
    fileSha256: 'h',
    headerRowIndex: 0,
    headers: ['Date', 'Note', 'Amount'],
    sampleRows: [['01/10/2026', 'Coffee Shop', '-120.00']],
    rowCount: 1,
    headerSignature: 's',
    mapping,
    mappingSource: 'GUESSED',
    dateFormats: ['dd/MM/yyyy', 'yyyy-MM-dd'],
    ...over,
  }) as TableReadResponse;

const previewResponse = (over: Partial<TablePreviewResponse> = {}): TablePreviewResponse =>
  ({
    fileSha256: 'h',
    periodStart: '2026-10-01',
    periodEnd: '2026-10-02',
    rows: [
      { rowNumber: 1, date: '2026-10-01', description: 'Coffee Shop', amount: 120, direction: 'DEBIT', status: 'NEW' },
      { rowNumber: 2, date: '2026-10-02', description: 'Odd Row', amount: 5, direction: 'DEBIT', status: 'DOUBTFUL', doubtReason: 'Date unclear' },
    ],
    newCount: 1,
    alreadyInCount: 0,
    doubtfulCount: 1,
    balanceChecked: true,
    balanceBreaks: [{ rowNumber: 2, expected: 880, found: 870 }],
    ...over,
  }) as TablePreviewResponse;

const pickFile = (container: HTMLElement, name = 'wallet.csv') => {
  const input = container.querySelector<HTMLInputElement>('input[type="file"]')!;
  fireEvent.change(input, { target: { files: [new File(['x'], name, { type: 'text/csv' })] } });
};

const apiError = (status: number, code: string, details?: Record<string, string>) =>
  new ApiError(status, { code, message: 'Server says no', details });

beforeEach(() => {
  post.mockReset();
  toastError.mockReset();
  invalidate.mockClear();
});

describe('TableImportFlow', () => {
  it('starts with the file picker for Excel and CSV', () => {
    const { container } = render(<TableImportFlow accountId="a1" />);
    expect(container.querySelector('input[type="file"]')).toHaveAttribute('accept', '.csv,.xlsx,.xls');
    expect(screen.queryByRole('button', { name: 'Preview import' })).not.toBeInTheDocument();
  });

  it('shows the Columns step for a guessed mapping, then the preview, then the result', async () => {
    post.mockImplementation((step: string) => {
      if (step === 'read') return Promise.resolve(readResponse());
      if (step === 'preview') return Promise.resolve(previewResponse());
      return Promise.resolve({ statementId: 's1', rowsRead: 2, created: 1, matched: 0, skippedDoubtful: 1 });
    });
    const { container } = render(<TableImportFlow accountId="a1" />);
    pickFile(container);

    const preview = await screen.findByRole('button', { name: 'Preview import' });
    expect(screen.getAllByText('Coffee Shop').length).toBeGreaterThan(0);
    expect(preview).toBeEnabled();
    fireEvent.click(preview);

    expect(await screen.findByRole('button', { name: 'Import transactions' })).toBeEnabled();
    expect(screen.getByText("Running balance doesn't match")).toBeInTheDocument();
    expect(screen.getByText(/Row 2: expected ₹880.00, found ₹870.00/)).toBeInTheDocument();
    expect(screen.getByText('Date unclear')).toBeInTheDocument();
    expect(post.mock.calls.find((c) => c[0] === 'preview')![2].mapping).toEqual(mapping);

    fireEvent.click(screen.getByRole('button', { name: 'Import transactions' }));
    expect(await screen.findByText('Imported 1 new, matched 0, skipped 1 doubtful')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View upload history' })).toHaveAttribute('href', '/accounts/a1/statements');
    expect(invalidate).toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Import another file' }));
    expect(container.querySelector('input[type="file"]')).toBeInTheDocument();
    expect(screen.queryByText(/^Imported 1 new/)).not.toBeInTheDocument();
  });

  it('keeps Preview disabled until the amount style is chosen', async () => {
    post.mockResolvedValue(readResponse({ mapping: { ...mapping, amountMode: null, amountColumn: null } as unknown as TableReadResponse['mapping'] }));
    const { container } = render(<TableImportFlow accountId="a1" />);
    pickFile(container);
    expect(await screen.findByRole('button', { name: 'Preview import' })).toBeDisabled();
  });

  it('skips the Columns step for a saved mapping and offers Change columns', async () => {
    post.mockImplementation((step: string) =>
      Promise.resolve(step === 'read' ? readResponse({ mappingSource: 'SAVED' }) : previewResponse({ balanceBreaks: [] })),
    );
    const { container } = render(<TableImportFlow accountId="a1" />);
    pickFile(container);
    expect(await screen.findByRole('button', { name: 'Import transactions' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Preview import' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Change columns' }));
    expect(await screen.findByRole('button', { name: 'Preview import' })).toBeInTheDocument();
  });

  it('disables Import transactions when nothing is new or to match', async () => {
    post.mockImplementation((step: string) =>
      Promise.resolve(
        step === 'read'
          ? readResponse({ mappingSource: 'SAVED' })
          : previewResponse({ newCount: 0, alreadyInCount: 0, balanceBreaks: [] }),
      ),
    );
    const { container } = render(<TableImportFlow accountId="a1" />);
    pickFile(container);
    expect(await screen.findByRole('button', { name: 'Import transactions' })).toBeDisabled();
  });

  it('stops on a file that is already imported, with a link to the upload history', async () => {
    post.mockResolvedValue(readResponse({ alreadyImportedStatementId: 's9' }));
    const { container } = render(<TableImportFlow accountId="a1" />);
    pickFile(container);
    expect(await screen.findByText('This file is already imported')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View upload history' })).toHaveAttribute('href', '/accounts/a1/statements');
    expect(screen.queryByRole('button', { name: 'Preview import' })).not.toBeInTheDocument();
  });

  it('asks for the password of a locked file, and says when it is wrong', async () => {
    post
      .mockRejectedValueOnce(apiError(400, 'VALIDATION_ERROR', { code: 'PASSWORD_REQUIRED' }))
      .mockRejectedValueOnce(apiError(400, 'VALIDATION_ERROR', { code: 'WRONG_PASSWORD' }))
      .mockResolvedValueOnce(readResponse());
    const { container } = render(<TableImportFlow accountId="a1" />);
    pickFile(container);

    const box = await screen.findByLabelText('File password');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeDisabled();
    fireEvent.change(box, { target: { value: 'nope' } });
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText("That password didn't work.")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('File password'), { target: { value: 'right' } });
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('button', { name: 'Preview import' })).toBeInTheDocument();
    expect(post.mock.calls[2][2].password).toBe('right');
  });

  it('shows a 409 from the preview as already imported', async () => {
    post.mockImplementation((step: string) =>
      step === 'read' ? Promise.resolve(readResponse()) : Promise.reject(apiError(409, 'STATEMENT_EXISTS')),
    );
    const { container } = render(<TableImportFlow accountId="a1" />);
    pickFile(container);
    fireEvent.click(await screen.findByRole('button', { name: 'Preview import' }));
    expect(await screen.findByText('This file is already imported')).toBeInTheDocument();
    expect(screen.getByText('Server says no')).toBeInTheDocument();
  });

  it('toasts the server message for any other read failure and returns to the picker', async () => {
    post.mockRejectedValue(apiError(400, 'VALIDATION_ERROR'));
    const { container } = render(<TableImportFlow accountId="a1" />);
    pickFile(container);
    await waitFor(() => expect(toastError).toHaveBeenCalled());
    expect(screen.queryByLabelText('File password')).not.toBeInTheDocument();
  });

  it('lists at most five balance breaks, then how many more', async () => {
    const breaks = Array.from({ length: 8 }, (_, i) => ({ rowNumber: i + 2, expected: 100, found: 90 }));
    post.mockImplementation((step: string) =>
      Promise.resolve(step === 'read' ? readResponse({ mappingSource: 'SAVED' }) : previewResponse({ balanceBreaks: breaks })),
    );
    const { container } = render(<TableImportFlow accountId="a1" />);
    pickFile(container);
    await screen.findByRole('button', { name: 'Import transactions' });
    expect(screen.getByText(/Row 6:/)).toBeInTheDocument();
    expect(screen.queryByText(/Row 7:/)).not.toBeInTheDocument();
    expect(screen.getByText('and 3 more')).toBeInTheDocument();
  });

  it('sends one commit when Import is clicked twice quickly', async () => {
    let finish: (v: unknown) => void = () => {};
    post.mockImplementation((step: string) => {
      if (step === 'read') return Promise.resolve(readResponse({ mappingSource: 'SAVED' }));
      if (step === 'preview') return Promise.resolve(previewResponse());
      return new Promise((resolve) => {
        finish = resolve;
      });
    });
    const { container } = render(<TableImportFlow accountId="a1" />);
    pickFile(container);
    const button = await screen.findByRole('button', { name: 'Import transactions' });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(post.mock.calls.filter((c) => c[0] === 'commit')).toHaveLength(1);
    finish({ statementId: 's1', rowsRead: 2, created: 1, matched: 0, skippedDoubtful: 1 });
    expect(await screen.findByText('Imported 1 new, matched 0, skipped 1 doubtful')).toBeInTheDocument();
  });

  it('reports busy while the import runs and not before', async () => {
    let finish: (v: unknown) => void = () => {};
    post.mockImplementation((step: string) => {
      if (step === 'read') return Promise.resolve(readResponse({ mappingSource: 'SAVED' }));
      if (step === 'preview') return Promise.resolve(previewResponse());
      return new Promise((resolve) => {
        finish = resolve;
      });
    });
    const onBusyChange = vi.fn();
    const { container } = render(<TableImportFlow accountId="a1" onBusyChange={onBusyChange} />);
    pickFile(container);
    fireEvent.click(await screen.findByRole('button', { name: 'Import transactions' }));
    await waitFor(() => expect(onBusyChange).toHaveBeenLastCalledWith(true));
    finish({ statementId: 's1', rowsRead: 2, created: 1, matched: 0, skippedDoubtful: 1 });
    await screen.findByText(/^Imported 1 new/);
    expect(onBusyChange).toHaveBeenLastCalledWith(false);
  });
});
