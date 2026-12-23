'use client';

import React from 'react';

import { DataTable } from '@/components/ds/DataTable/DataTable';
import { createDataTableColumnHelper } from '@/components/ds/DataTable/types';
import { ListRow } from '@/components/ds/ListRow/ListRow';
import { Text } from '@/components/ds/Text/Text';
import { formatCount } from '@/lib/format';

import type { ChatStepResult } from './chat.types';

interface Row {
  id: string;
  cells: string[];
}

const ch = createDataTableColumnHelper<Row>();

/** Results wider than this are drawn as a stacked list; the chat column is too narrow for more table columns. */
const MAX_TABLE_COLUMNS = 5;

/** Table headers are single-line; names longer than this in total would be cut, so the list form is used instead. */
const MAX_TABLE_HEADER_CHARS = 60;

/** The first value is the title; the other columns follow as "name value" joined with " · ". */
function subLine(columns: string[], cells: string[]): string {
  return columns
    .slice(1)
    .flatMap((name, i) => (cells[i + 1] === undefined ? [] : [`${name} ${cells[i + 1]}`]))
    .join(' · ');
}

/** What one step returned, as the server sent it: a compact table, with a caption when rows or columns were cut. */
export function ChatStepResultTable({ result }: { result: ChatStepResult }) {
  const { columns, rows, totalRows, truncated } = result;
  const data = React.useMemo<Row[]>(() => rows.map((cells, i) => ({ id: String(i), cells })), [rows]);
  const tableColumns = React.useMemo(
    () =>
      columns.map((name, i) =>
        ch.display({
          id: String(i),
          header: name,
          meta: { size: 'md', wrap: true, phone: i === 0 ? 'main' : 'hidden' },
          cell: ({ row }) => (
            <Text variant={i === 0 ? 'body-strong' : 'body'}>
              {row.original.cells[i] ?? ''}
            </Text>
          ),
        }),
      ),
    [columns],
  );
  const asTable =
    columns.length <= MAX_TABLE_COLUMNS && columns.reduce((sum, name) => sum + name.length, 0) <= MAX_TABLE_HEADER_CHARS;
  const phoneSub = (row: Row) => subLine(columns, row.cells);

  return (
    <div className="flex flex-col gap-space-6">
      {asTable ? (
        <DataTable columns={tableColumns} data={data} getRowId={(row) => row.id} phoneSub={phoneSub} size="sm" />
      ) : (
        <div className="flex flex-col">
          {data.map((row) => (
            <ListRow key={row.id} wrap title={row.cells[0] ?? ''} subtitle={subLine(columns, row.cells)} />
          ))}
        </div>
      )}
      {truncated ? (
        <Text variant="caption" tone="ink-3">
          Showing {formatCount(rows.length)} of {formatCount(totalRows)} rows
        </Text>
      ) : null}
    </div>
  );
}
