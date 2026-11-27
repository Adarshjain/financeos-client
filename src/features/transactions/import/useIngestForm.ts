'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import React, { useState } from 'react';

import { emitJobStarted } from '@/features/jobs/jobsBus';
import { useJobStatusPolling } from '@/features/jobs/useJobStatusPolling';
import { type Account, isAccountClosed, supportsFileImport } from '@/lib/account.types';
// Stays on the browser client: a multipart upload (server actions cap bodies at 1 MB and would double the transfer).
import { api } from '@/lib/api/client';
import { multipartBodySerializer } from '@/lib/api/multipart';
import { formatCount } from '@/lib/format';
import { notify } from '@/lib/notify';
import { startFlow } from '@/lib/observability/flow';
import { invalidateMoneyQueries } from '@/lib/query/invalidate';
import { keys } from '@/lib/query/keys';
import { toastError } from '@/lib/toastError';

import { formatFileSize, MAX_REQUEST_BYTES, MAX_REQUEST_MB } from './fileLimits';
import { importFailureSummary } from './importModel';

interface UseIngestFormProps {
  accounts: Account[];
  /** From `?account=`; honoured only when that account is uploadable. */
  initialAccountId?: string;
  /** The toast when the import succeeds; the page says where to see it. */
  completedMessage?: string;
  /** Ends the toast when some files failed, pointing at where the per-file results are. */
  failedHint?: string;
}

export function useIngestForm({
  accounts,
  initialAccountId,
  completedMessage = 'Statement ingestion completed — see results below.',
  failedHint = 'See results below.',
}: UseIngestFormProps) {
  const qc = useQueryClient();
  /** '' is "Detect automatically". */
  const [selectedAccountId, setSelectedAccountId] = useState<string>(() => {
    const match = initialAccountId ? accounts.find((a) => a.id === initialAccountId) : undefined;
    return match && supportsFileImport(match.type) && !isAccountClosed(match) ? match.id : '';
  });
  const [files, setFiles] = useState<File[]>([]);
  const [isDragActive, setIsDragActive] = useState(false);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);

  // statement.upload flow: from submit to the job's result (or the upload's failure).
  const uploadFlow = React.useRef<{ jobId: string | null; end: ReturnType<typeof startFlow>['end'] } | null>(null);

  const { isPolling } = useJobStatusPolling(activeJobId, (job) => {
    if (uploadFlow.current && uploadFlow.current.jobId === activeJobId) {
      uploadFlow.current.end(job.status === 'SUCCEEDED' && !importFailureSummary(job)?.allFailed ? 'ok' : 'error');
      uploadFlow.current = null;
    }
    if (job.status === 'SUCCEEDED') {
      const failure = importFailureSummary(job);
      if (!failure) notify.success(completedMessage);
      else if (failure.allFailed) notify.error(`${failure.text} ${failedHint}`);
      else notify.warning(`${failure.text} ${failedHint}`);
      qc.invalidateQueries({ queryKey: keys.transactions.all });
      // Imported transactions move balances, the emergency fund and dashboard widgets too.
      void invalidateMoneyQueries(qc);
    } else if (job.status === 'FAILED') {
      notify.error(job.errorMessage || "Couldn't process the import. Try again.");
    } else {
      notify.info('Import cancelled');
    }
    // The toast points at the jobs panel, so refresh it now rather than on its next poll tick.
    qc.invalidateQueries({ queryKey: keys.jobs.all });
    // Files the server could not place wait in "Needs an account" and the Inbox.
    qc.invalidateQueries({ queryKey: keys.heldUploads.all });
    qc.invalidateQueries({ queryKey: keys.inbox.all });
    setActiveJobId(null);
  });

  const ingestMutation = useMutation({
    // No account: the server finds each file's account from its bank and number.
    mutationFn: (input: { accountId: string; files: File[] }) =>
      (input.accountId
        ? api.POST('/api/v1/accounts/{accountId}/ingest', {
            params: { path: { accountId: input.accountId } },
            body: { files: input.files },
            bodySerializer: multipartBodySerializer,
          })
        : api.POST('/api/v1/ingest', {
            body: { files: input.files },
            bodySerializer: multipartBodySerializer,
          })
      ).then((r) => r.data!),
  });

  // Two busy phases: the multipart POST itself (can take a while for large PDFs), then the
  // background job. Both lock the form so the user always sees that something is happening.
  const isSending = ingestMutation.isPending;
  const isProcessing = Boolean(activeJobId) && isPolling;
  const isUploading = isSending || isProcessing;

  // Bank, credit card and wallet accounts take a file (server rejects the rest); exclude closed
  const uploadableAccounts = accounts.filter(
    (acc) => supportsFileImport(acc.type) && !isAccountClosed(acc)
  );

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragActive(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragActive(false);
  };

  const addFiles = (newFiles: File[]) => {
    const validFiles: File[] = [];
    const invalidFiles: string[] = [];
    const oversizedFiles: string[] = [];

    newFiles.forEach((file) => {
      const ext = file.name.split('.').pop()?.toLowerCase();
      if (ext !== 'pdf' && ext !== 'xlsx' && ext !== 'xls') {
        invalidFiles.push(file.name);
        return;
      }
      if (file.size > MAX_REQUEST_BYTES) {
        oversizedFiles.push(`${file.name} (${formatFileSize(file.size)})`);
        return;
      }
      validFiles.push(file);
    });

    if (invalidFiles.length > 0) {
      notify.error(
        `Invalid file format: ${invalidFiles.join(
          ', '
        )}. Only PDF and Excel are allowed.`
      );
    }

    if (oversizedFiles.length > 0) {
      notify.error(
        `Too large (max ${MAX_REQUEST_MB}MB per upload): ${oversizedFiles.join(
          ', '
        )}.`
      );
    }

    if (validFiles.length > 0) {
      setFiles((prev) => [...prev, ...validFiles]);
      notify.success(`Added ${formatCount(validFiles.length, ['file', 'files'])} to the queue`);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      addFiles(Array.from(e.dataTransfer.files));
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      addFiles(Array.from(e.target.files));
      e.target.value = '';
    }
  };

  const removeFile = (index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const clearAllFiles = () => {
    setFiles([]);
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (isUploading) return;
    if (files.length === 0) {
      notify.error('Select at least one file to upload.');
      return;
    }

    const totalBytes = files.reduce((sum, f) => sum + f.size, 0);
    if (totalBytes > MAX_REQUEST_BYTES) {
      notify.error(
        `Upload is ${formatFileSize(
          totalBytes
        )}; the limit is ${MAX_REQUEST_MB}MB per upload. Remove some files and try again.`
      );
      return;
    }

    const toastId = notify.loading(
      `Uploading ${formatCount(files.length, ['file', 'files'])}…`
    );
    // A second submit while a flow is open ends the first as failed rather than dropping it.
    uploadFlow.current?.end('error');
    const flow = startFlow('statement.upload');
    uploadFlow.current = { jobId: null, end: flow.end };
    try {
      const response = await ingestMutation.mutateAsync({
        accountId: selectedAccountId,
        files,
      });
      if (response?.jobId) {
        const jobId = response.jobId;
        uploadFlow.current = { jobId, end: flow.end };
        setActiveJobId(jobId);
        emitJobStarted(jobId);
        setFiles([]);
        notify.info('Upload complete — processing in the background', {
          id: toastId,
        });
      } else {
        flow.end('empty');
        uploadFlow.current = null;
        notify.dismiss(toastId);
      }
    } catch (err: unknown) {
      flow.end('error');
      uploadFlow.current = null;
      notify.dismiss(toastId);
      toastError(err, "Couldn't start the import. Try again.");
    }
  };

  return {
    selectedAccountId,
    setSelectedAccountId,
    files,
    isDragActive,
    isUploading,
    isSending,
    uploadableAccounts,
    addFiles,
    handleDragOver,
    handleDragLeave,
    handleDrop,
    handleFileChange,
    removeFile,
    clearAllFiles,
    handleSubmit,
  };
}
