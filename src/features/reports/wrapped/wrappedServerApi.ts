import { reportsApi } from '@/lib/apiClient';

import type { WrappedResponse } from './wrapped.types';

// The fetch helper of the Wrapped page. The loader imports it (never apiClient directly), so a test replaces one module.

export function fetchWrapped(year?: number): Promise<WrappedResponse> {
  return reportsApi.wrapped(year);
}
