import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/api/server', () => ({
  serverApi: { GET: vi.fn(), POST: vi.fn(), PUT: vi.fn(), PATCH: vi.fn(), DELETE: vi.fn() },
}));

import { serverApi as api } from '@/lib/api/server';
import { keys } from '@/lib/query/keys';

import { useBillSpendSummary, useStatementBills } from '../useBills';

function wrapperFor() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity, staleTime: 30_000 } } });
  const Wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
  return { qc, Wrapper };
}

beforeEach(() => vi.resetAllMocks());

describe('useStatementBills', () => {
  it('asks for closed cards that still owe and keys the result for the page prefetch', async () => {
    vi.mocked(api.GET).mockResolvedValue({ data: [{ accountId: 'a' }] } as never);
    const { qc, Wrapper } = wrapperFor();
    const { result } = renderHook(() => useStatementBills(), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.data).toEqual([{ accountId: 'a' }]));
    expect(api.GET).toHaveBeenCalledWith('/api/v1/bills', { params: { query: { includeClosedUnpaid: true } } });
    expect(qc.getQueryData(keys.bills.statementList())).toBeDefined();
    expect(qc.getQueryData(keys.bills.list({}))).toBeUndefined();
  });

  it('does not fetch again when the page already put the list in the cache', async () => {
    const { qc, Wrapper } = wrapperFor();
    // The key the page's server prefetch builds.
    qc.setQueryData(keys.bills.statementList(), [{ accountId: 'a' }]);
    const { result } = renderHook(() => useStatementBills(), { wrapper: Wrapper });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(result.current.data).toEqual([{ accountId: 'a' }]);
    expect(result.current.fetchStatus).toBe('idle');
    expect(api.GET).not.toHaveBeenCalled();
  });
});

describe('useBillSpendSummary', () => {
  it('fetches the summary for the ids under a key the page prefetch uses', async () => {
    vi.mocked(api.GET).mockResolvedValue({ data: { totalSpend: 5, transactionCount: 1, categories: [], largest: [] } } as never);
    const { qc, Wrapper } = wrapperFor();
    const { result } = renderHook(() => useBillSpendSummary(['s1', 's2']), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.data?.totalSpend).toBe(5));
    expect(api.GET).toHaveBeenCalledWith('/api/v1/bills/spend-summary', {
      params: { query: { statementIds: ['s1', 's2'], top: undefined } },
    });
    expect(qc.getQueryData(keys.bills.spendSummary(['s1', 's2']))).toBeDefined();
  });

  it('does not fetch again when the page already put the summary in the cache', async () => {
    const { qc, Wrapper } = wrapperFor();
    // The key the page's server prefetch builds for the same ids.
    qc.setQueryData(keys.bills.spendSummary(['s1', 's2']), { totalSpend: 5, transactionCount: 1, categories: [], largest: [] });
    const { result } = renderHook(() => useBillSpendSummary(['s1', 's2']), { wrapper: Wrapper });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(result.current.data?.totalSpend).toBe(5);
    expect(result.current.fetchStatus).toBe('idle');
    expect(api.GET).not.toHaveBeenCalled();
  });

  it('does not fetch without statement ids', async () => {
    const { Wrapper } = wrapperFor();
    const { result } = renderHook(() => useBillSpendSummary([]), { wrapper: Wrapper });
    expect(result.current.fetchStatus).toBe('idle');
    expect(api.GET).not.toHaveBeenCalled();
  });

  it('is invalidated with the bills, so Mark paid and Edit details refresh it', () => {
    expect(keys.bills.spendSummary(['s1'])).toEqual(expect.arrayContaining([...keys.bills.all]));
  });
});
