// Stays on the browser client: a multipart upload (server actions cap bodies at 1 MB and would double the transfer).
import { api } from '@/lib/api/client';
import { multipartBodySerializer } from '@/lib/api/multipart';

import type { TableCommitResponse, TableMapping, TablePreviewResponse, TableReadResponse } from './tableImportModel';

const PATHS = {
  read: '/api/v1/accounts/{accountId}/table-import/read',
  preview: '/api/v1/accounts/{accountId}/table-import/preview',
  commit: '/api/v1/accounts/{accountId}/table-import/commit',
} as const;

interface Responses {
  read: TableReadResponse;
  preview: TablePreviewResponse;
  commit: TableCommitResponse;
}

export interface TableImportParts {
  file: File;
  password?: string;
  mapping?: TableMapping;
}

/**
 * One table-import call. The password and the mapping go as form fields of the multipart body (never the address:
 * the generated types list them as query parameters, the server reads either), so the body is typed loosely here.
 */
export async function postTableImport<S extends keyof Responses>(
  step: S,
  accountId: string,
  parts: TableImportParts,
): Promise<Responses[S]> {
  const body = {
    file: parts.file,
    password: parts.password || undefined,
    mapping: parts.mapping ? JSON.stringify(parts.mapping) : undefined,
  };
  const init = { params: { path: { accountId } }, body, bodySerializer: multipartBodySerializer };
  const { data } = await api.POST(PATHS[step] as typeof PATHS.read, init as never);
  return data as unknown as Responses[S];
}
