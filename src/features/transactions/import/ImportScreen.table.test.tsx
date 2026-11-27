import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => '/transactions/import' }));
vi.mock('@tanstack/react-query', () => ({ useQueryClient: () => ({ invalidateQueries: vi.fn() }) }));
vi.mock('@/features/shell/ShellPage', () => ({ ShellPage: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock('@/features/transactions/form/AddTransactionProvider', () => ({ useAddTransaction: () => ({ open: vi.fn() }) }));
vi.mock('@/lib/query', () => ({ useAccounts: (a: unknown) => ({ data: a }) }));
vi.mock('@/features/jobs/jobsBus', () => ({ subscribeJobStarted: () => () => {} }));
vi.mock('@/features/jobs/useJobMutations', () => ({ useJobMutations: () => ({ cancel: vi.fn(), retry: vi.fn(), busy: false }) }));
vi.mock('@/features/jobs/useJobsHistory', () => ({ useJobsHistory: () => ({ jobs: [], isPending: false, totalElements: 0, totalPages: 1 }) }));
let form: Record<string, unknown> = {};
vi.mock('./useIngestForm', () => ({ useIngestForm: () => form }));
vi.mock('./HeldUploads', () => ({ HeldUploads: () => null }));
vi.mock('./table/TableImportFlow', () => ({ TableImportFlow: ({ accountId, onBusyChange }: { accountId: string; onBusyChange?: (b: boolean) => void }) => <div data-testid="table-flow">{accountId}<button onClick={() => onBusyChange?.(true)}>go busy</button></div> }));

import { ImportScreen } from './ImportScreen';

const accounts = [
  { id: 'w1', name: 'Wallet', type: 'generic', warnings: [] },
  { id: 'b1', name: 'Savings', type: 'bank_account', warnings: [] },
] as never;

const formFor = (selectedAccountId: string) => ({
  selectedAccountId, setSelectedAccountId: vi.fn(), files: [], isUploading: false, isSending: false,
  uploadableAccounts: accounts, addFiles: vi.fn(), removeFile: vi.fn(), clearAllFiles: vi.fn(), handleSubmit: vi.fn(),
});

describe('ImportScreen with a wallet', () => {
  it('shows the table import instead of the statement upload for a wallet account', () => {
    form = formFor('w1');
    render(<ImportScreen initialAccounts={accounts} since="2026-09-22T18:30:00.000Z" />);
    expect(screen.getByTestId('table-flow')).toHaveTextContent('w1');
    expect(screen.queryByTestId('import-form')).not.toBeInTheDocument();
  });

  it('keeps the statement upload for a bank account and for automatic detection', () => {
    for (const id of ['b1', '']) {
      form = formFor(id);
      const { unmount } = render(<ImportScreen initialAccounts={accounts} since="2026-09-22T18:30:00.000Z" />);
      expect(screen.getByTestId('import-form')).toBeInTheDocument();
      expect(screen.queryByTestId('table-flow')).not.toBeInTheDocument();
      unmount();
    }
  });

  it('disables the account picker while the table flow is busy', () => {
    form = formFor('w1');
    render(<ImportScreen initialAccounts={accounts} since="2026-09-22T18:30:00.000Z" />);
    const picker = screen.getByRole('combobox');
    expect(picker).toBeEnabled();
    fireEvent.click(screen.getByText('go busy'));
    expect(screen.getByRole('combobox')).toBeDisabled();
  });
});
