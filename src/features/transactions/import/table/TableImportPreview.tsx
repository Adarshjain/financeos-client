'use client';

import React from 'react';

import { Banner } from '@/components/ds/Banner/Banner';
import { Button } from '@/components/ds/Button/Button';
import { DataTable } from '@/components/ds/DataTable/DataTable';
import { createDataTableColumnHelper } from '@/components/ds/DataTable/types';
import { Pager } from '@/components/ds/Pager/Pager';
import { StatusWords } from '@/components/ds/StatusWords/StatusWords';
import { Text } from '@/components/ds/Text/Text';
import { Amount } from '@/components/organisms/Amount/Amount';
import { formatCount, formatDate, formatMoney } from '@/lib/format';

import {
  canImport,
  pageSlice,
  PREVIEW_PAGE_SIZE,
  STATUS_WORD,
  type TablePreviewResponse,
  type TablePreviewRow,
} from './tableImportModel';

/** A long run of balance breaks lists the first few; the rest is a count. */
const MAX_BREAKS_SHOWN = 5;

const helper = createDataTableColumnHelper<TablePreviewRow>();

const columns = helper.columns([
  helper.accessor('rowNumber', { id: 'rowNumber', header: '#', meta: { size: 'xs', align: 'end', phone: 'hidden' } }),
  helper.display({
    id: 'date',
    header: 'Date',
    meta: { size: 'sm', phone: 'hidden' },
    cell: ({ row }) => (row.original.date ? formatDate(row.original.date, 'list') : ''),
  }),
  helper.display({
    id: 'description',
    header: 'Description',
    meta: { size: 'fill', wrap: true, phone: 'main' },
    cell: ({ row }) => row.original.description ?? '',
  }),
  helper.display({
    id: 'status',
    header: 'Status',
    meta: { size: 'lg', wrap: true, phone: 'status' },
    cell: ({ row }) => {
      const word = STATUS_WORD[row.original.status];
      return (
        <div className="flex flex-col">
          <StatusWords items={[{ tone: word.tone, label: word.label }]} />
          {row.original.doubtReason ? (
            <Text variant="caption" tone="ink-3" as="span">
              {row.original.doubtReason}
            </Text>
          ) : null}
        </div>
      );
    },
  }),
  helper.display({
    id: 'balance',
    header: 'Balance',
    meta: { size: 'sm', align: 'end', phone: 'hidden' },
    cell: ({ row }) => (row.original.balance == null ? '' : formatMoney(row.original.balance, { decimals: 'exact' })),
  }),
  helper.display({
    id: 'amount',
    header: 'Amount',
    meta: { size: 'sm', align: 'end', phone: 'amount' },
    cell: ({ row }) =>
      row.original.amount == null ? null : (
        <Amount
          variant="body"
          value={row.original.amount}
          direction={row.original.direction === 'CREDIT' ? 'credit' : 'debit'}
          decimals="exact"
          symbol={false}
        />
      ),
  }),
]);

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 flex flex-col gap-space-2">
      <Text variant="label" tone="ink-3" as="div">
        {label}
      </Text>
      <Text variant="figure" as="div">
        {value}
      </Text>
    </div>
  );
}

/** The Preview step: what the import would do, row by row, before anything is written. */
export function TableImportPreview({
  preview,
  page,
  onPageChange,
  onImport,
  onChangeColumns,
  busy,
}: {
  preview: TablePreviewResponse;
  page: number;
  onPageChange: (page: number) => void;
  onImport: () => void;
  onChangeColumns: () => void;
  busy: boolean;
}) {
  const rows = React.useMemo(() => pageSlice(preview.rows, page), [preview.rows, page]);
  const pager = (
    <Pager
      variant="compact"
      page={page}
      size={PREVIEW_PAGE_SIZE}
      totalElements={preview.rows.length}
      unit="rows"
      onPageChange={onPageChange}
    />
  );

  return (
    <div className="flex flex-col gap-space-12 desk:gap-space-16">
      <div className="grid grid-cols-2 desk:grid-cols-4 gap-space-8">
        <Stat label="New" value={formatCount(preview.newCount)} />
        <Stat label="Already in FinanceOS" value={formatCount(preview.alreadyInCount)} />
        <Stat label="Doubtful (not imported)" value={formatCount(preview.doubtfulCount)} />
        {preview.periodStart && preview.periodEnd ? (
          <Stat
            label="Period"
            value={`${formatDate(preview.periodStart, 'list')} to ${formatDate(preview.periodEnd, 'list')}`}
          />
        ) : null}
      </div>
      {preview.balanceBreaks.length > 0 ? (
        <Banner tone="warning" title="Running balance doesn't match">
          {preview.balanceBreaks.slice(0, MAX_BREAKS_SHOWN).map((b) => (
            <div key={b.rowNumber}>
              Row {b.rowNumber}: expected {formatMoney(b.expected, { decimals: 'exact' })}, found{' '}
              {formatMoney(b.found, { decimals: 'exact' })}
            </div>
          ))}
          {preview.balanceBreaks.length > MAX_BREAKS_SHOWN ? (
            <Text variant="body" as="p">
              and {preview.balanceBreaks.length - MAX_BREAKS_SHOWN} more
            </Text>
          ) : null}
        </Banner>
      ) : null}
      <DataTable
        columns={columns}
        data={rows}
        getRowId={(r) => String(r.rowNumber)}
        pager={pager}
        phoneSub={(r) => (r.date ? formatDate(r.date, 'list') : '')}
      />
      <div className="flex items-center gap-space-8">
        <Button onClick={onImport} disabled={!canImport(preview)} loading={busy}>
          Import transactions
        </Button>
        <Button variant="secondary" onClick={onChangeColumns} disabled={busy}>
          Change columns
        </Button>
      </div>
    </div>
  );
}
