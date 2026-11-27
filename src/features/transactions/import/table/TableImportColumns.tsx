'use client';

import React from 'react';

import { Button } from '@/components/ds/Button/Button';
import { DataTable } from '@/components/ds/DataTable/DataTable';
import { createDataTableColumnHelper } from '@/components/ds/DataTable/types';
import { Select } from '@/components/ds/Select/Select';

import {
  AMOUNT_MODE_OPTIONS,
  type AmountMode,
  type ColumnsForm,
  headerOptions,
  isFormComplete,
  NO_COLUMN,
  type TableReadResponse,
} from './tableImportModel';

interface SampleRow {
  id: string;
  cells: string[];
}

const helper = createDataTableColumnHelper<SampleRow>();

/** One sample column per header of the file, so the person sees what each column holds. */
function sampleColumns(headers: readonly string[]) {
  const labels = headerOptions(headers);
  return helper.columns(
    labels.map((h, i) =>
      helper.display({
        id: `c${i}`,
        header: h.label,
        meta: { size: 'md', wrap: true, phone: i === 0 ? 'main' : 'hidden' },
        cell: ({ row }) => row.original.cells[i] ?? '',
      }),
    ),
  );
}

/** The Columns step: what the file holds, then which column is which. */
export function TableImportColumns({
  read,
  form,
  onChange,
  onContinue,
  busy,
}: {
  read: TableReadResponse;
  form: ColumnsForm;
  onChange: (patch: Partial<ColumnsForm>) => void;
  onContinue: () => void;
  busy: boolean;
}) {
  const columns = React.useMemo(() => sampleColumns(read.headers), [read.headers]);
  const rows = React.useMemo<SampleRow[]>(() => read.sampleRows.map((cells, i) => ({ id: String(i), cells })), [read.sampleRows]);
  const required = headerOptions(read.headers);
  const optional = [{ value: NO_COLUMN, label: 'None' }, ...required];

  const requiredSelect = (label: string, key: keyof ColumnsForm) => (
    <Select
      label={label}
      options={required}
      value={form[key] === null ? undefined : String(form[key])}
      onValueChange={(v) => onChange({ [key]: Number(v) })}
    />
  );
  const optionalSelect = (label: string, key: keyof ColumnsForm) => (
    <Select
      label={label}
      options={optional}
      value={form[key] === null ? NO_COLUMN : String(form[key])}
      onValueChange={(v) => onChange({ [key]: v === NO_COLUMN ? null : Number(v) })}
    />
  );

  return (
    <div className="flex flex-col gap-space-12 desk:gap-space-16">
      <DataTable columns={columns} data={rows} getRowId={(r) => r.id} phoneSub={(r) => r.cells.slice(1).join(' · ')} />
      <div className="grid grid-cols-1 desk:grid-cols-2 gap-space-8 desk:gap-space-16">
        {requiredSelect('Date column', 'dateColumn')}
        <Select
          label="Date format"
          options={read.dateFormats.map((f) => ({ value: f, label: f }))}
          value={form.dateFormat || undefined}
          onValueChange={(v) => onChange({ dateFormat: v as string })}
        />
        {requiredSelect('Description column', 'descriptionColumn')}
        {optionalSelect('More details column', 'moreColumn')}
        <Select
          label="Amount style"
          options={AMOUNT_MODE_OPTIONS}
          value={form.amountMode ?? undefined}
          onValueChange={(v) => onChange({ amountMode: v as AmountMode })}
        />
        {form.amountMode === 'SIGNED' ? requiredSelect('Amount column', 'amountColumn') : null}
        {form.amountMode === 'AMOUNT_AND_TYPE' ? (
          <>
            {requiredSelect('Amount column', 'amountColumn')}
            {requiredSelect('Type column', 'typeColumn')}
          </>
        ) : null}
        {form.amountMode === 'DEBIT_CREDIT' ? (
          <>
            {requiredSelect('Money out column', 'debitColumn')}
            {requiredSelect('Money in column', 'creditColumn')}
          </>
        ) : null}
        {optionalSelect('Balance column', 'balanceColumn')}
        {optionalSelect('Status column', 'statusColumn')}
      </div>
      <div>
        <Button onClick={onContinue} disabled={!isFormComplete(form)} loading={busy}>
          Preview import
        </Button>
      </div>
    </div>
  );
}
