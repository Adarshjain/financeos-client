'use client';

import { useQueryClient } from '@tanstack/react-query';
import React from 'react';

import { invalidateMoneyQueries } from '@/lib/query/invalidate';
import { keys } from '@/lib/query/keys';
import { toastError } from '@/lib/toastError';

import { postTableImport } from './tableImportApi';
import {
  type ColumnsForm,
  EMPTY_FORM,
  formFromMapping,
  isFormComplete,
  isStatementExists,
  mappingFromForm,
  type PasswordIssue,
  passwordIssue,
  PREVIEW_PAGE_SIZE,
  stepAfterRead,
  type TableCommitResponse,
  type TablePreviewResponse,
  type TableReadResponse,
  type TableStep,
} from './tableImportModel';

/** The state machine of one file's import: read, (password), columns, preview, commit, done. */
export function useTableImport(accountId: string) {
  const qc = useQueryClient();
  const [step, setStep] = React.useState<TableStep>('pick');
  const [file, setFile] = React.useState<File | null>(null);
  const [password, setPassword] = React.useState('');
  const [passwordProblem, setPasswordProblem] = React.useState<PasswordIssue | null>(null);
  const [read, setRead] = React.useState<TableReadResponse | null>(null);
  const [form, setForm] = React.useState<ColumnsForm>(EMPTY_FORM);
  const [preview, setPreview] = React.useState<TablePreviewResponse | null>(null);
  /** A preview or the import itself is running; the current step stays on screen. */
  const [busy, setBusy] = React.useState(false);
  const [commit, setCommit] = React.useState<TableCommitResponse | null>(null);
  const [existsMessage, setExistsMessage] = React.useState<string | null>(null);
  const [previewPage, setPreviewPage] = React.useState(0);
  // A late answer for a file the person has since removed must not move the flow.
  const run = React.useRef(0);
  // Set synchronously, before the request: two quick clicks must send one preview or commit.
  const inFlight = React.useRef(false);

  const reset = React.useCallback(() => {
    run.current += 1;
    inFlight.current = false;
    setBusy(false);
    setStep('pick');
    setFile(null);
    setPassword('');
    setPasswordProblem(null);
    setRead(null);
    setForm(EMPTY_FORM);
    setPreview(null);
    setCommit(null);
    setExistsMessage(null);
    setPreviewPage(0);
  }, []);

  const loadPreview = async (f: File, pw: string, current: ColumnsForm, from: 'columns' | 'preview') => {
    if (inFlight.current) return;
    inFlight.current = true;
    const id = ++run.current;
    setBusy(true);
    try {
      const result = await postTableImport('preview', accountId, { file: f, password: pw, mapping: mappingFromForm(current) });
      if (id !== run.current) return;
      setBusy(false);
      if (result.alreadyImportedStatementId) {
        setExistsMessage(null);
        setStep('exists');
        return;
      }
      setPreview(result);
      setPreviewPage(0);
      setStep('preview');
    } catch (e) {
      if (id !== run.current) return;
      setBusy(false);
      if (isStatementExists(e)) {
        setExistsMessage(e instanceof Error ? e.message : null);
        setStep('exists');
        return;
      }
      toastError(e, "Couldn't read the rows. Check the columns and try again.");
      setStep('columns');
      if (from === 'preview') setPreview(null);
    } finally {
      if (id === run.current) inFlight.current = false;
    }
  };

  const readFile = async (f: File, pw: string) => {
    const id = ++run.current;
    setStep('reading');
    try {
      const result = await postTableImport('read', accountId, { file: f, password: pw });
      if (id !== run.current) return;
      setRead(result);
      const prefilled = formFromMapping(result.mapping, result.dateFormats);
      setForm(prefilled);
      const next = stepAfterRead(result);
      if (next === 'preview') await loadPreview(f, pw, prefilled, 'preview');
      else setStep(next);
    } catch (e) {
      if (id !== run.current) return;
      const issue = passwordIssue(e);
      if (issue) {
        setPasswordProblem(issue);
        setStep('password');
        return;
      }
      toastError(e, "Couldn't read the file. Try again.");
      reset();
    }
  };

  const selectFile = (f: File) => {
    reset();
    setFile(f);
    void readFile(f, '');
  };

  const submitPassword = () => {
    if (!file || !password) return;
    setPasswordProblem(null);
    void readFile(file, password);
  };

  const updateForm = (patch: Partial<ColumnsForm>) => setForm((prev) => ({ ...prev, ...patch }));

  const continueToPreview = () => {
    if (!file || !isFormComplete(form)) return;
    void loadPreview(file, password, form, 'columns');
  };

  const changeColumns = () => setStep('columns');

  const importNow = async () => {
    if (!file || inFlight.current) return;
    inFlight.current = true;
    const id = ++run.current;
    setBusy(true);
    try {
      const result = await postTableImport('commit', accountId, { file, password, mapping: mappingFromForm(form) });
      if (id !== run.current) return;
      setBusy(false);
      setCommit(result);
      setStep('done');
      void qc.invalidateQueries({ queryKey: keys.transactions.all });
      void qc.invalidateQueries({ queryKey: keys.statements.all });
      // Imported transactions move balances, the emergency fund and dashboard widgets too.
      void invalidateMoneyQueries(qc);
    } catch (e) {
      if (id !== run.current) return;
      setBusy(false);
      if (isStatementExists(e)) {
        setExistsMessage(e instanceof Error ? e.message : null);
        setStep('exists');
        return;
      }
      toastError(e, "Couldn't import the transactions. Try again.");
    } finally {
      if (id === run.current) inFlight.current = false;
    }
  };

  return {
    step,
    busy,
    file,
    read,
    form,
    preview,
    commit,
    existsMessage,
    password,
    setPassword,
    passwordProblem,
    previewPage,
    setPreviewPage,
    pageSize: PREVIEW_PAGE_SIZE,
    selectFile,
    submitPassword,
    updateForm,
    continueToPreview,
    changeColumns,
    importNow,
    reset,
  };
}

export type TableImportController = ReturnType<typeof useTableImport>;
