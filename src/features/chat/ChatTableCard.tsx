'use client';

import React from 'react';

import { Button } from '@/components/ds/Button/Button';
import { Card } from '@/components/ds/Card/Card';
import { DataTable } from '@/components/ds/DataTable/DataTable';
import { createDataTableColumnHelper } from '@/components/ds/DataTable/types';
import { Text } from '@/components/ds/Text/Text';
import { formatCount } from '@/lib/format';

import { answerColumnSize, formatAnswerCell, tableToTsv } from './answerModel';
import type { ChatTableBlock } from './chat.types';
import { copyText } from './copyText';

interface Row {
  id: string;
  cells: Record<string, string>;
  /** Second-line text by column key; absent when the row has none. */
  subs: Record<string, string>;
}

const ch = createDataTableColumnHelper<Row>();

const isNumeric = (c: ChatTableBlock['columns'][number]) => c.align === 'right' || c.format === 'inr' || c.format === 'number';

/** One table block: a card with the title, row count, a Copy table link and the rows. */
export function ChatTableCard({ table }: { table: ChatTableBlock }) {
  const { columns, rows } = table;
  const data = React.useMemo<Row[]>(
    () =>
      rows.map((r, i) => ({
        id: String(i),
        cells: Object.fromEntries(columns.map((c) => [c.key, formatAnswerCell(r[c.key], c.format)])),
        subs: Object.fromEntries(columns.flatMap((c) => (c.subKey && r[c.subKey] ? [[c.key, String(r[c.subKey])]] : []))),
      })),
    [rows, columns],
  );
  const tableColumns = React.useMemo(() => {
    const amountKey = columns.find(isNumeric)?.key;
    return columns.map((c, i) =>
      ch.display({
        id: c.key,
        header: c.label,
        meta: {
          ...answerColumnSize([c.label, ...data.flatMap((r) => [r.cells[c.key], r.subs[c.key] ?? ''])], { first: i === 0, numeric: isNumeric(c) }),
          align: isNumeric(c) ? 'end' : 'start',
          phone: i === 0 ? 'main' : c.key === amountKey ? 'amount' : 'hidden',
          wrap: true,
        },
        cell: ({ row }) => {
          const second = row.original.subs[c.key];
          return (
            <>
              <Text variant={i === 0 ? 'body-strong' : 'body'}>{row.original.cells[c.key]}</Text>
              {second ? (
                // On phone the main column's second line is drawn by phoneSub.
                <Text variant="caption" tone="ink-3" as="div" className={i === 0 ? 'max-desk:hidden' : undefined}>
                  {second}
                </Text>
              ) : null}
            </>
          );
        },
      }),
    );
  }, [columns, data]);

  const phoneSub = (row: Row) => {
    const amountKey = columns.find(isNumeric)?.key;
    const rest = columns
      .slice(1)
      .filter((c) => c.key !== amountKey)
      .flatMap((c) => [`${c.label} ${row.cells[c.key]}`, row.subs[c.key]]);
    return [row.subs[columns[0]?.key], ...rest].filter(Boolean).join(' · ');
  };

  const copy = () => {
    void copyText(tableToTsv(table), 'Table copied');
  };

  return (
    <Card>
      <Card.Header>
        <div className="min-w-0">
          {table.title ? (
            <Card.Title truncate={false} className="break-words">
              {table.title}
            </Card.Title>
          ) : null}
          <Card.Subtitle>{formatCount(rows.length, ['row', 'rows'])}</Card.Subtitle>
        </div>
        <div className="shrink-0 flex items-center">
          <Text variant="label" as="span">
            <Button variant="link" size="sm" onClick={copy}>
              Copy table
            </Button>
          </Text>
        </div>
      </Card.Header>
      <DataTable columns={tableColumns} data={data} getRowId={(row) => row.id} phoneSub={phoneSub} sortMode="client" />
    </Card>
  );
}
