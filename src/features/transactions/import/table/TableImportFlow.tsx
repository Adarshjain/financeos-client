'use client';

import Link from 'next/link';
import React from 'react';

import { Banner } from '@/components/ds/Banner/Banner';
import { Button } from '@/components/ds/Button/Button';
import { DropZone } from '@/components/ds/DropZone/DropZone';
import { Text } from '@/components/ds/Text/Text';

import { formatFileSize } from '../fileLimits';
import { TableImportColumns } from './TableImportColumns';
import { ACCEPTED_TABLE_FILES, doneMessage, statementsHref } from './tableImportModel';
import { TableImportPassword } from './TableImportPassword';
import { TableImportPreview } from './TableImportPreview';
import { useTableImport } from './useTableImport';

/** The wallet import: add an Excel or CSV file, tell the app what each column holds, check the preview, import. */
export function TableImportFlow({ accountId, onBusyChange }: { accountId: string; onBusyChange?: (busy: boolean) => void }) {
  const flow = useTableImport(accountId);
  const working = flow.busy || flow.step === 'reading';
  React.useEffect(() => {
    onBusyChange?.(working);
  }, [working, onBusyChange]);
  React.useEffect(() => () => onBusyChange?.(false), [onBusyChange]);
  const { step, file, read, preview, commit } = flow;
  const history = statementsHref(accountId);

  return (
    <div className="flex flex-col gap-space-8 desk:gap-space-16" data-testid="table-import">
      {step !== 'done' ? (
        <DropZone
          title="Add a wallet export"
          hint="CSV, XLSX or XLS · one file at a time"
          buttonLabel="Choose file"
          accept={ACCEPTED_TABLE_FILES}
          multiple={false}
          disabled={step === 'reading' || flow.busy}
          onFilesSelected={(files) => files[0] && flow.selectFile(files[0])}
          queuedFiles={file ? [{ id: file.name, name: file.name, size: formatFileSize(file.size) }] : []}
          onRemoveFile={flow.reset}
        />
      ) : null}
      {step === 'reading' ? (
        <Text variant="body" tone="ink-3" as="p">
          Reading the file…
        </Text>
      ) : null}
      {step === 'password' ? (
        <TableImportPassword
          password={flow.password}
          onPasswordChange={flow.setPassword}
          issue={flow.passwordProblem}
          onSubmit={flow.submitPassword}
        />
      ) : null}
      {step === 'exists' ? (
        <Banner tone="info" title="This file is already imported" action={{ label: 'View upload history', href: history }}>
          {flow.existsMessage}
        </Banner>
      ) : null}
      {step === 'columns' && read ? (
        <TableImportColumns
          read={read}
          form={flow.form}
          onChange={flow.updateForm}
          onContinue={flow.continueToPreview}
          busy={flow.busy}
        />
      ) : null}
      {step === 'preview' && preview ? (
        <TableImportPreview
          preview={preview}
          page={flow.previewPage}
          onPageChange={flow.setPreviewPage}
          onImport={() => void flow.importNow()}
          onChangeColumns={flow.changeColumns}
          busy={flow.busy}
        />
      ) : null}
      {step === 'done' && commit ? (
        <div className="flex flex-col gap-space-8">
          <Banner tone="success">{doneMessage(commit)}</Banner>
          <div className="flex items-center gap-space-8">
            <Text variant="label" as="span">
              <Button asChild variant="link" size="sm">
                <Link href={history}>View upload history</Link>
              </Button>
            </Text>
            <Button variant="secondary" onClick={flow.reset}>
              Import another file
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
