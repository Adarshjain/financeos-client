import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { wrapped } from '@/features/reports/wrapped/wrapped.fixtures';
import { renderWithQuery } from '@/test/renderWithQuery';

import DsWrappedPage from './page';

const router = { push: vi.fn(), refresh: vi.fn(), replace: vi.fn() };
vi.mock('next/navigation', () => ({
  unstable_rethrow: () => undefined,
  useRouter: () => router,
  usePathname: () => '/reports/wrapped',
  useSearchParams: () => new URLSearchParams(),
}));

const server = vi.hoisted(() => ({ fetchWrapped: vi.fn() }));
vi.mock('@/features/reports/wrapped/wrappedServerApi', () => server);

const open = async (query: Record<string, string>) => renderWithQuery(await DsWrappedPage({ searchParams: Promise.resolve(query) }));

beforeEach(() => {
  vi.clearAllMocks();
  server.fetchWrapped.mockResolvedValue(wrapped());
});

describe('/reports/wrapped', () => {
  it('fetches the year in the address once', async () => {
    await open({ year: '2025' });
    expect(server.fetchWrapped).toHaveBeenCalledTimes(1);
    expect(server.fetchWrapped).toHaveBeenCalledWith(2025);
    expect(screen.getByText('Spending in 2025')).toBeInTheDocument();
  });

  it('leaves the year to the server when the address holds junk', async () => {
    await open({ year: 'soon' });
    expect(server.fetchWrapped).toHaveBeenCalledTimes(1);
    expect(server.fetchWrapped).toHaveBeenCalledWith(undefined);
  });

  it('says so when the year cannot be loaded', async () => {
    server.fetchWrapped.mockRejectedValue(new Error('down'));
    await open({});
    expect(screen.getByText("Couldn't load your year")).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Wrapped' })).toBeNull();
  });
});
