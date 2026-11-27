import { describe, expect, it } from 'vitest';

import { ApiError } from '@/lib/api/client';

import {
  canImport,
  type ColumnsForm,
  doneMessage,
  EMPTY_FORM,
  formFromMapping,
  headerOptions,
  isFormComplete,
  isStatementExists,
  mappingFromForm,
  pageCount,
  pageSlice,
  passwordIssue,
  statementsHref,
  stepAfterRead,
  type TableMapping,
  type TablePreviewResponse,
  type TableReadResponse,
} from './tableImportModel';

const FORMATS = ['dd/MM/yyyy', 'yyyy-MM-dd'];

const base: ColumnsForm = { ...EMPTY_FORM, dateColumn: 0, dateFormat: 'dd/MM/yyyy', descriptionColumn: 1 };

const apiError = (status: number, code: string, details?: Record<string, string>) =>
  new ApiError(status, { code, message: 'm', details });

const mapping = (over: Partial<TableMapping> = {}): TableMapping => ({
  dateColumn: 0,
  dateFormat: 'dd/MM/yyyy',
  descriptionColumns: [1],
  amountMode: 'SIGNED',
  amountColumn: 2,
  debitColumn: null,
  creditColumn: null,
  typeColumn: null,
  balanceColumn: null,
  statusColumn: null,
  ...over,
});

const read = (over: Partial<TableReadResponse> = {}): TableReadResponse =>
  ({
    fileName: 'wallet.csv',
    fileSha256: 'abc',
    headerRowIndex: 0,
    headers: ['Date', 'Note', 'Amount'],
    sampleRows: [],
    rowCount: 3,
    headerSignature: 'sig',
    mapping: mapping() as unknown as TableReadResponse['mapping'],
    mappingSource: 'GUESSED',
    dateFormats: FORMATS,
    ...over,
  }) as TableReadResponse;

describe('isFormComplete', () => {
  it('needs a date, its format and a description first', () => {
    expect(isFormComplete({ ...base, amountMode: 'SIGNED', amountColumn: 2 })).toBe(true);
    expect(isFormComplete({ ...base, dateColumn: null, amountMode: 'SIGNED', amountColumn: 2 })).toBe(false);
    expect(isFormComplete({ ...base, dateFormat: '', amountMode: 'SIGNED', amountColumn: 2 })).toBe(false);
    expect(isFormComplete({ ...base, descriptionColumn: null, amountMode: 'SIGNED', amountColumn: 2 })).toBe(false);
  });

  it('needs the columns of the chosen amount style', () => {
    expect(isFormComplete({ ...base, amountMode: null })).toBe(false);
    expect(isFormComplete({ ...base, amountMode: 'SIGNED', amountColumn: null })).toBe(false);
    expect(isFormComplete({ ...base, amountMode: 'AMOUNT_AND_TYPE', amountColumn: 2 })).toBe(false);
    expect(isFormComplete({ ...base, amountMode: 'AMOUNT_AND_TYPE', amountColumn: 2, typeColumn: 3 })).toBe(true);
    expect(isFormComplete({ ...base, amountMode: 'DEBIT_CREDIT', debitColumn: 2 })).toBe(false);
    expect(isFormComplete({ ...base, amountMode: 'DEBIT_CREDIT', debitColumn: 2, creditColumn: 3 })).toBe(true);
  });

  it('accepts column 0 (an index, not a flag)', () => {
    expect(isFormComplete({ ...base, dateColumn: 0, descriptionColumn: 0, amountMode: 'SIGNED', amountColumn: 0 })).toBe(true);
  });
});

describe('formFromMapping and mappingFromForm', () => {
  it('prefills both description columns and treats a missing column as none', () => {
    const form = formFromMapping(mapping({ descriptionColumns: [1, 4], balanceColumn: null }), FORMATS);
    expect(form.descriptionColumn).toBe(1);
    expect(form.moreColumn).toBe(4);
    expect(form.balanceColumn).toBeNull();
    expect(form.amountMode).toBe('SIGNED');
  });

  it('leaves a date format the server does not list, and a null amount style, for the person to pick', () => {
    const form = formFromMapping(mapping({ dateFormat: 'zz', amountMode: null }), FORMATS);
    expect(form.dateFormat).toBe('');
    expect(form.amountMode).toBeNull();
  });

  it('sends only the columns the amount style uses', () => {
    const m = mappingFromForm({ ...base, moreColumn: 4, amountMode: 'DEBIT_CREDIT', debitColumn: 2, creditColumn: 3, amountColumn: 9, typeColumn: 8 });
    expect(m.descriptionColumns).toEqual([1, 4]);
    expect(m.debitColumn).toBe(2);
    expect(m.creditColumn).toBe(3);
    expect(m.amountColumn).toBeNull();
    expect(m.typeColumn).toBeNull();
  });
});

describe('stepAfterRead', () => {
  it('stops on a file that is already imported', () => {
    expect(stepAfterRead(read({ alreadyImportedStatementId: 's1' }))).toBe('exists');
  });

  it('skips the Columns step for a complete saved mapping', () => {
    expect(stepAfterRead(read({ mappingSource: 'SAVED' }))).toBe('preview');
  });

  it('shows the Columns step for a guess, or a saved mapping that is incomplete', () => {
    expect(stepAfterRead(read({ mappingSource: 'GUESSED' }))).toBe('columns');
    expect(stepAfterRead(read({ mappingSource: 'SAVED', mapping: mapping({ amountMode: null }) as unknown as TableReadResponse['mapping'] }))).toBe('columns');
  });
});

describe('error codes', () => {
  it('reads the password codes from details', () => {
    expect(passwordIssue(apiError(400, 'VALIDATION_ERROR', { code: 'PASSWORD_REQUIRED' }))).toBe('required');
    expect(passwordIssue(apiError(400, 'VALIDATION_ERROR', { code: 'WRONG_PASSWORD' }))).toBe('wrong');
    expect(passwordIssue(apiError(400, 'VALIDATION_ERROR'))).toBeNull();
    expect(passwordIssue(new Error('x'))).toBeNull();
  });

  it('knows a 409 STATEMENT_EXISTS', () => {
    expect(isStatementExists(apiError(409, 'STATEMENT_EXISTS'))).toBe(true);
    expect(isStatementExists(apiError(409, 'CONFLICT'))).toBe(false);
  });
});

describe('preview helpers', () => {
  it('pages 50 rows at a time', () => {
    const rows = Array.from({ length: 120 }, (_, i) => i);
    expect(pageCount(120)).toBe(3);
    expect(pageSlice(rows, 0)).toHaveLength(50);
    expect(pageSlice(rows, 2)).toEqual(rows.slice(100));
  });

  it('allows the import only when there is something new or to match', () => {
    const p = (newCount: number, alreadyInCount: number) => ({ newCount, alreadyInCount }) as TablePreviewResponse;
    expect(canImport(p(0, 0))).toBe(false);
    expect(canImport(p(0, 2))).toBe(true);
    expect(canImport(p(3, 0))).toBe(true);
  });

  it('words the result and names a blank header', () => {
    expect(doneMessage({ statementId: 's', rowsRead: 6, created: 4, matched: 1, skippedDoubtful: 1 })).toBe('Imported 4 new, matched 1, skipped 1 doubtful');
    expect(headerOptions(['Date', ' '])).toEqual([
      { value: '0', label: 'Date' },
      { value: '1', label: 'Column 2' },
    ]);
  });

  it('links the account Statements tab', () => {
    expect(statementsHref('a1')).toBe('/accounts/a1/statements');
  });
});
