import React from 'react';

import { parseWrappedUrl } from '@/features/reports/wrapped/wrappedModel';
import { WrappedScreen } from '@/features/reports/wrapped/WrappedScreen';
import { loadWrappedScreen } from '@/features/reports/wrapped/wrappedScreenData';
import { LoadError } from '@/features/shell/LoadError';
import type { SearchParams } from '@/features/shell/searchParams';

export const metadata = { title: 'Wrapped' };

/** /reports/wrapped. The year is in the URL (`?year=`) and answered by the server; without it the server picks one. */
export default async function DsWrappedPage({ searchParams }: { searchParams: SearchParams }) {
  const result = await loadWrappedScreen(parseWrappedUrl(await searchParams));
  if (!result.ok) return <LoadError what="your year" reference={result.reference} />;
  return <WrappedScreen data={result.data} />;
}
