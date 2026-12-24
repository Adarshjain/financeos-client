import { type Loaded, loaded } from '@/features/shell/loadHelpers';

import type { WrappedResponse } from './wrapped.types';
import { fetchWrapped } from './wrappedServerApi';

/** What the Wrapped page shows for the address's year. */
export function loadWrappedScreen(state: { year?: number }): Promise<Loaded<WrappedResponse>> {
  return loaded(fetchWrapped(state.year));
}
