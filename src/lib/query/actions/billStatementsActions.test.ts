import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ GET: vi.fn() }));
vi.mock('@/lib/api/server', () => ({ serverApi: api }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

import { loadBills, loadBillSpendSummary } from '@/lib/query/actions/billActions';

beforeEach(() => vi.resetAllMocks());

const ok = <T>(data: T) => ({ success: true, data });

describe('loadBills with closed unpaid cards', () => {
  it('sends includeClosedUnpaid when asked', async () => {
    api.GET.mockResolvedValue({ data: [{ accountId: 'a' }] });
    expect(await loadBills(null, true)).toEqual(ok([{ accountId: 'a' }]));
    expect(api.GET).toHaveBeenCalledWith('/api/v1/bills', { params: { query: { includeClosedUnpaid: true } } });
  });

  it('leaves the param out when not asked', async () => {
    api.GET.mockResolvedValue({ data: [] });
    await loadBills(null, false);
    expect(api.GET).toHaveBeenLastCalledWith('/api/v1/bills', { params: { query: {} } });
  });
});

describe('loadBillSpendSummary', () => {
  it('passes the statement ids and top, and returns the summary', async () => {
    const summary = { totalSpend: 1, transactionCount: 1, categories: [], largest: [] };
    api.GET.mockResolvedValue({ data: summary });
    expect(await loadBillSpendSummary(['s1', 's2'], 3)).toEqual(ok(summary));
    expect(api.GET).toHaveBeenCalledWith('/api/v1/bills/spend-summary', {
      params: { query: { statementIds: ['s1', 's2'], top: 3 } },
    });
  });

  it('leaves top undefined by default', async () => {
    api.GET.mockResolvedValue({ data: {} });
    await loadBillSpendSummary(['s1']);
    expect(api.GET).toHaveBeenLastCalledWith('/api/v1/bills/spend-summary', {
      params: { query: { statementIds: ['s1'], top: undefined } },
    });
  });
});
