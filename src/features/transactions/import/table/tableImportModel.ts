import { accountHref } from '@/features/accounts/detail/accountTabsModel';
import { ApiError } from '@/lib/api/client';
import type { Schemas } from '@/lib/api/types';
import { formatCount } from '@/lib/format';

export type TableReadResponse = Schemas['TableImportReadResponse'];
export type TablePreviewResponse = Schemas['TableImportPreviewResponse'];
export type TableCommitResponse = Schemas['TableImportCommitResponse'];
export type TablePreviewRow = Schemas['TableImportRow'];
export type AmountMode = 'SIGNED' | 'DEBIT_CREDIT' | 'AMOUNT_AND_TYPE';

/** The mapping the server reads and writes; an optional column the file lacks is null. */
export interface TableMapping {
  dateColumn: number | null;
  dateFormat: string | null;
  descriptionColumns: number[];
  amountMode: AmountMode | null;
  amountColumn: number | null;
  debitColumn: number | null;
  creditColumn: number | null;
  typeColumn: number | null;
  balanceColumn: number | null;
  statusColumn: number | null;
}

/** Where the person is in importing one file. */
export type TableStep = 'pick' | 'reading' | 'password' | 'exists' | 'columns' | 'preview' | 'done';

/** Rows of the preview per page (the preview is one response, paged here). */
export const PREVIEW_PAGE_SIZE = 50;

export const ACCEPTED_TABLE_FILES = '.csv,.xlsx,.xls';

export const AMOUNT_MODE_OPTIONS: { value: AmountMode; label: string }[] = [
  { value: 'SIGNED', label: 'One amount column (minus = money out)' },
  { value: 'DEBIT_CREDIT', label: 'Separate money out and money in columns' },
  { value: 'AMOUNT_AND_TYPE', label: 'Amount + a type column' },
];

/** The "no column" choice of an optional field in a Select (a Select value is a string). */
export const NO_COLUMN = 'none';

/** The Columns form: a column is its 0-based index into the file's headers. */
export interface ColumnsForm {
  dateColumn: number | null;
  dateFormat: string;
  descriptionColumn: number | null;
  moreColumn: number | null;
  amountMode: AmountMode | null;
  amountColumn: number | null;
  debitColumn: number | null;
  creditColumn: number | null;
  typeColumn: number | null;
  balanceColumn: number | null;
  statusColumn: number | null;
}

export const EMPTY_FORM: ColumnsForm = {
  dateColumn: null,
  dateFormat: '',
  descriptionColumn: null,
  moreColumn: null,
  amountMode: null,
  amountColumn: null,
  debitColumn: null,
  creditColumn: null,
  typeColumn: null,
  balanceColumn: null,
  statusColumn: null,
};

const col = (n: number | null | undefined): number | null => (typeof n === 'number' && n >= 0 ? n : null);

/** Prefills the form from the server's saved or guessed mapping. */
export function formFromMapping(mapping: Partial<TableMapping> | null | undefined, dateFormats: readonly string[]): ColumnsForm {
  const m = mapping ?? {};
  const description = (m.descriptionColumns ?? []).filter((c) => col(c) !== null);
  return {
    dateColumn: col(m.dateColumn),
    dateFormat: m.dateFormat && dateFormats.includes(m.dateFormat) ? m.dateFormat : '',
    descriptionColumn: description[0] ?? null,
    moreColumn: description[1] ?? null,
    amountMode: m.amountMode ?? null,
    amountColumn: col(m.amountColumn),
    debitColumn: col(m.debitColumn),
    creditColumn: col(m.creditColumn),
    typeColumn: col(m.typeColumn),
    balanceColumn: col(m.balanceColumn),
    statusColumn: col(m.statusColumn),
  };
}

/** True when every column the chosen amount style needs is set, with a date, its format and a description. */
export function isFormComplete(form: ColumnsForm): boolean {
  if (form.dateColumn === null || !form.dateFormat || form.descriptionColumn === null) return false;
  switch (form.amountMode) {
    case 'SIGNED':
      return form.amountColumn !== null;
    case 'AMOUNT_AND_TYPE':
      return form.amountColumn !== null && form.typeColumn !== null;
    case 'DEBIT_CREDIT':
      return form.debitColumn !== null && form.creditColumn !== null;
    default:
      return false;
  }
}

/** The mapping to send: only the columns the amount style uses, the description columns in order. */
export function mappingFromForm(form: ColumnsForm): TableMapping {
  const mode = form.amountMode;
  return {
    dateColumn: form.dateColumn,
    dateFormat: form.dateFormat,
    descriptionColumns: [form.descriptionColumn, form.moreColumn].filter((c): c is number => c !== null),
    amountMode: mode,
    amountColumn: mode === 'SIGNED' || mode === 'AMOUNT_AND_TYPE' ? form.amountColumn : null,
    debitColumn: mode === 'DEBIT_CREDIT' ? form.debitColumn : null,
    creditColumn: mode === 'DEBIT_CREDIT' ? form.creditColumn : null,
    typeColumn: mode === 'AMOUNT_AND_TYPE' ? form.typeColumn : null,
    balanceColumn: form.balanceColumn,
    statusColumn: form.statusColumn,
  };
}

/** The step a freshly read file starts at: a file already imported stops, a saved complete mapping skips the Columns step. */
export function stepAfterRead(read: TableReadResponse): 'exists' | 'columns' | 'preview' {
  if (read.alreadyImportedStatementId) return 'exists';
  const saved = read.mappingSource === 'SAVED' && isFormComplete(formFromMapping(read.mapping, read.dateFormats));
  return saved ? 'preview' : 'columns';
}

/** The server's error code: `details.code` when it sends one (locked files), else the response's own `code`. */
export function tableErrorCode(error: unknown): string | null {
  if (!(error instanceof ApiError)) return null;
  return error.response.details?.code ?? error.response.code ?? null;
}

export type PasswordIssue = 'required' | 'wrong';

export function passwordIssue(error: unknown): PasswordIssue | null {
  const code = tableErrorCode(error);
  if (code === 'PASSWORD_REQUIRED') return 'required';
  if (code === 'WRONG_PASSWORD') return 'wrong';
  return null;
}

/** The same file, or the same exact dates, is already imported. */
export function isStatementExists(error: unknown): boolean {
  return tableErrorCode(error) === 'STATEMENT_EXISTS';
}

/** Select options for the file's headers; a blank header reads "Column 3". */
export function headerOptions(headers: readonly string[]): { value: string; label: string }[] {
  return headers.map((h, i) => ({ value: String(i), label: h.trim() ? h : `Column ${i + 1}` }));
}

export function pageCount(total: number, size = PREVIEW_PAGE_SIZE): number {
  return Math.max(1, Math.ceil(total / size));
}

export function pageSlice<T>(rows: readonly T[], page: number, size = PREVIEW_PAGE_SIZE): T[] {
  return rows.slice(page * size, page * size + size);
}

/** Import is allowed when there is something new to add or something to match. */
export function canImport(preview: TablePreviewResponse): boolean {
  return preview.newCount + preview.alreadyInCount > 0;
}

export const STATUS_WORD: Record<TablePreviewRow['status'], { label: string; tone: 'success' | 'neutral' | 'warning' }> = {
  NEW: { label: 'New', tone: 'success' },
  ALREADY_IN: { label: 'Already in FinanceOS', tone: 'neutral' },
  DOUBTFUL: { label: 'Doubtful', tone: 'warning' },
};

/** "Imported 12 new, matched 3, skipped 1 doubtful". */
export function doneMessage(c: TableCommitResponse): string {
  return `Imported ${c.created} new, matched ${c.matched}, skipped ${c.skippedDoubtful} doubtful`;
}

export function rowsLabel(n: number): string {
  return formatCount(n, ['row', 'rows']);
}

/** The account's Statements tab, where the upload history lives. */
export function statementsHref(accountId: string): string {
  return `${accountHref(accountId)}/statements`;
}
