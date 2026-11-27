import type { ApiClient } from '../fixtures/api';
import { expectStatus } from '../fixtures/api';
import { istToday } from '../fixtures/dates';
import { genWalletCsv, WALLET_HEADERS, type WalletRow } from '../fixtures/gen/walletTable';
import { createBankAccount, createGenericAccount } from '../fixtures/seed/accounts';
import { getAccountStatements, getStatement } from '../fixtures/seed/statements';
import { expect, test } from '../fixtures/test';

const MAPPING = {
  dateColumn: 0,
  dateFormat: 'dd/MM/yyyy',
  descriptionColumns: [1],
  amountMode: 'SIGNED',
  amountColumn: 2,
};

const ROWS: WalletRow[] = [
  { date: istToday(-5), note: 'Coffee Shop', amount: -120 },
  { date: istToday(-4), note: 'Top up', amount: 500 },
  { date: istToday(-3), note: 'Bookstore', amount: -250 },
];

type Step = 'read' | 'preview' | 'commit';

async function call(api: ApiClient, step: Step, accountId: string, file: { name: string; buffer: Buffer; type?: string }, mapping?: object, password?: string) {
  const form = new FormData();
  form.append('file', new Blob([new Uint8Array(file.buffer)], { type: file.type ?? 'text/csv' }), file.name);
  if (password) form.append('password', password);
  if (mapping) form.append('mapping', JSON.stringify(mapping));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (api as any).POST(`/api/v1/accounts/{accountId}/table-import/${step}`, {
    params: { path: { accountId } },
    body: form,
    bodySerializer: (b: unknown) => b,
  });
}

const csv = (rows = ROWS, name = 'wallet.csv', headers: readonly string[] = WALLET_HEADERS) => ({ name, buffer: genWalletCsv(rows, headers) });

test.describe('Table import API', () => {
  test('POST /read returns the file, its headers, a guessed mapping and the date formats', async ({ api }) => {
    const account = await createGenericAccount(api, { name: 'Read Wallet' });
    const res = await call(api, 'read', account.id, csv());
    expectStatus(res, 200);
    expect(res.data.fileName).toBe('wallet.csv');
    expect(res.data.headers).toEqual([...WALLET_HEADERS]);
    expect(res.data.headerRowIndex).toBe(1);
    expect(res.data.rowCount).toBe(3);
    expect(res.data.sampleRows.length).toBeGreaterThan(0);
    expect(res.data.mappingSource).toBe('GUESSED');
    expect(res.data.dateFormats).toContain('dd/MM/yyyy');
    expect(res.data.fileSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(res.data.alreadyImportedStatementId ?? null).toBeNull();
  });

  test('POST /preview marks each row and writes nothing', async ({ api }) => {
    const account = await createGenericAccount(api, { name: 'Preview Wallet' });
    const rows = [...ROWS, { date: istToday(-2), note: 'Mystery Row', amount: 'abc' }];
    const res = await call(api, 'preview', account.id, csv(rows), MAPPING);
    expectStatus(res, 200);
    expect(res.data.newCount).toBe(3);
    expect(res.data.alreadyInCount).toBe(0);
    expect(res.data.doubtfulCount).toBe(1);
    expect(res.data.rows).toHaveLength(4);
    const doubtful = res.data.rows.find((r: { status: string }) => r.status === 'DOUBTFUL');
    expect(doubtful.doubtReason).toBeTruthy();
    const coffee = res.data.rows.find((r: { description: string }) => r.description === 'Coffee Shop');
    expect(coffee).toMatchObject({ amount: 120, direction: 'DEBIT', status: 'NEW' });
    expect(res.data.periodStart).toBe(istToday(-5));

    expect(await getAccountStatements(api, account.id)).toEqual([]);
    expect((await api.GET('/api/v1/accounts/{id}', { params: { path: { id: account.id } } })).data!.lastTransactionDate ?? null).toBeNull();
  });

  test('POST /commit creates the rows, skips doubtful ones and records a TABLE_IMPORT statement', async ({ api }) => {
    const account = await createGenericAccount(api, { name: 'Commit Wallet' });
    const rows = [...ROWS, { date: istToday(-2), note: 'Mystery Row', amount: 'abc' }];
    const res = await call(api, 'commit', account.id, csv(rows), MAPPING);
    expectStatus(res, 200);
    expect(res.data).toMatchObject({ created: 3, matched: 0, skippedDoubtful: 1 });

    const statements = await getAccountStatements(api, account.id);
    expect(statements).toHaveLength(1);
    expect(statements[0].id).toBe(res.data.statementId);
    expect(statements[0].statementType).toBe('TABLE_IMPORT');
    const detail = await getStatement(api, res.data.statementId);
    expect(detail.lines.map((l) => l.description).sort()).toEqual(['Bookstore', 'Coffee Shop', 'Top up']);
  });

  test('the same file again is already imported: /read says so, /commit answers 409 STATEMENT_EXISTS', async ({ api }) => {
    const account = await createGenericAccount(api, { name: 'Twice Wallet' });
    const first = await call(api, 'commit', account.id, csv(), MAPPING);
    expectStatus(first, 200);

    const read = await call(api, 'read', account.id, csv());
    expectStatus(read, 200);
    expect(read.data.alreadyImportedStatementId).toBe(first.data.statementId);

    const again = await call(api, 'commit', account.id, csv(), MAPPING);
    expectStatus(again, 409);
    expect(again.error.code).toBe('STATEMENT_EXISTS');
    expect(await getAccountStatements(api, account.id)).toHaveLength(1);
  });

  test('a second file with the same headers reads back the saved mapping', async ({ api }) => {
    const account = await createGenericAccount(api, { name: 'Saved Wallet' });
    expectStatus(await call(api, 'commit', account.id, csv(), MAPPING), 200);

    const other = csv([{ date: istToday(-1), note: 'Snack Bar', amount: -60 }], 'wallet-2.csv');
    const read = await call(api, 'read', account.id, other);
    expectStatus(read, 200);
    expect(read.data.mappingSource).toBe('SAVED');
    expect(read.data.mapping).toMatchObject(MAPPING);
  });

  test('a bad mapping is a 400 with a message', async ({ api }) => {
    const account = await createGenericAccount(api, { name: 'Bad Mapping Wallet' });
    const res = await call(api, 'preview', account.id, csv(), { ...MAPPING, amountColumn: 99 });
    expectStatus(res, 400);
    expect(res.error.message).toBeTruthy();
  });

  test('only a wallet or cash account can use it: a bank account is a 400', async ({ api }) => {
    const bank = await createBankAccount(api, { name: 'Table Bank', openingBalance: 1000 });
    const res = await call(api, 'read', bank.id, csv());
    expectStatus(res, 400);
    expect(res.error.message).toBeTruthy();
  });

  test('a PDF is a 400 that says to export Excel or CSV', async ({ api }) => {
    const account = await createGenericAccount(api, { name: 'Pdf Wallet' });
    const res = await call(api, 'read', account.id, { name: 'wallet.pdf', buffer: Buffer.from('%PDF-1.4 test'), type: 'application/pdf' });
    expectStatus(res, 400);
    expect(res.error.message).toBe("Wallet PDFs can't be read yet. Export the history as Excel or CSV from the wallet app and upload that.");
  });

  test('deleting the statement removes the rows it created, and the file can be imported again', async ({ api }) => {
    const account = await createGenericAccount(api, { name: 'Undo Wallet' });
    const commit = await call(api, 'commit', account.id, csv(), MAPPING);
    expectStatus(commit, 200);
    const ids = (await getStatement(api, commit.data.statementId)).lines.map((l) => l.transactionId);
    expect(ids).toHaveLength(3);

    const del = await api.DELETE('/api/v1/accounts/{accountId}/statements/{statementId}', {
      params: { path: { accountId: account.id, statementId: commit.data.statementId } },
    });
    expectStatus(del, 200);
    expect(await getAccountStatements(api, account.id)).toEqual([]);
    for (const id of ids) {
      expectStatus(await api.GET('/api/v1/transactions/{id}', { params: { path: { id } } }), 404);
    }

    const again = await call(api, 'commit', account.id, csv(), MAPPING);
    expectStatus(again, 200);
    expect(again.data.created).toBe(3);
  });
});
