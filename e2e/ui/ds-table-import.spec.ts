import type { Page } from '@playwright/test';

import { makeApi } from '../fixtures/api';
import type { CreatedUser } from '../fixtures/auth';
import { createUser } from '../fixtures/auth';
import { loginContext } from '../fixtures/browser';
import { istToday } from '../fixtures/dates';
import { genWalletCsv, genWalletXlsx, type WalletRow } from '../fixtures/gen/walletTable';
import { createGenericAccount } from '../fixtures/seed/accounts';
import { getAccountStatements, getStatement } from '../fixtures/seed/statements';
import { expect, test } from '../fixtures/test';

const ROWS: WalletRow[] = [
  { date: istToday(-5), note: 'Coffee Shop', amount: -120 },
  { date: istToday(-4), note: 'Top up', amount: 500 },
  { date: istToday(-3), note: 'Bookstore', amount: -250 },
];

const csv = (name: string, rows: WalletRow[] = ROWS) => ({ name, mimeType: 'text/csv', buffer: genWalletCsv(rows) });

/** Picks the account on the Import page. */
async function chooseAccount(page: Page, name: string) {
  await page.goto('/transactions/import');
  await page.getByRole('combobox', { name: 'Account' }).click();
  await page.getByRole('option', { name: new RegExp(name) }).click();
}

/** Makes sure the Columns step reads "one amount column": a guess may leave the amount style for the person to pick. */
async function pickSignedAmount(page: Page) {
  await page.getByRole('combobox', { name: 'Amount style' }).click();
  await page.getByRole('option', { name: 'One amount column (minus = money out)' }).click();
  const amount = page.getByRole('combobox', { name: 'Amount column' });
  if (!/Amount/.test((await amount.textContent()) ?? '')) {
    await amount.click();
    await page.getByRole('option', { name: 'Amount', exact: true }).click();
  }
}

const VIEWPORTS = [
  { name: 'desktop 1440px', tag: '@ui', width: 1440, height: 900 },
  { name: 'phone 390px', tag: '@ui @mobile', width: 390, height: 844 },
];

for (const viewport of VIEWPORTS) {
  test.describe(`/ds Import a wallet file, ${viewport.name} (${viewport.tag})`, () => {
    let currentUser: CreatedUser;

    test.beforeEach(async ({ context, request, page }) => {
      test.setTimeout(120000);
      currentUser = await createUser(request, 'ui-ds-table-import');
      await loginContext(context, currentUser.cookie);
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
    });

    test('CSV: guessed columns, preview, import, then the upload history lists it and deleting it removes the rows', async ({ page }) => {
      const api = makeApi(currentUser.cookie);
      const account = await createGenericAccount(api, { name: 'Table Wallet' });

      await chooseAccount(page, account.name);
      await page.locator('input[type=file]').setInputFiles(csv('wallet-oct.csv'));

      await expect(page.getByRole('button', { name: 'Preview import' })).toBeVisible({ timeout: 30000 });
      await expect(page.getByText('Coffee Shop').filter({ visible: true }).first()).toBeVisible();
      await pickSignedAmount(page);
      await page.getByRole('button', { name: 'Preview import' }).click();

      await expect(page.getByRole('button', { name: 'Import transactions' })).toBeEnabled({ timeout: 30000 });
      await expect(page.getByText('Coffee Shop').filter({ visible: true }).first()).toBeVisible();
      await page.getByRole('button', { name: 'Import transactions' }).click();

      await expect(page.getByText('Imported 3 new, matched 0, skipped 0 doubtful')).toBeVisible({ timeout: 30000 });
      await page.getByRole('link', { name: 'View upload history' }).click();
      await expect(page).toHaveURL(new RegExp(`/accounts/${account.id}/statements`), { timeout: 60000 });
      await expect(page.getByText('3 lines').filter({ visible: true }).first()).toBeVisible({ timeout: 30000 });

      const [statement] = await getAccountStatements(api, account.id);
      const ids = (await getStatement(api, statement.id)).lines.map((l) => l.transactionId);
      expect(ids).toHaveLength(3);

      // A wallet statement cannot be moved or edited: only deleted.
      await page.getByRole('button', { name: 'More actions' }).click();
      await expect(page.getByRole('menuitem', { name: 'Move to another account' })).toHaveCount(0);
      await expect(page.getByRole('menuitem', { name: 'Edit details' })).toHaveCount(0);
      await page.getByRole('menuitem', { name: 'Delete statement' }).click();
      const dialog = page.getByRole('dialog');
      await expect(dialog.getByRole('button', { name: 'Delete', exact: true })).toBeEnabled({ timeout: 30000 });
      await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
      await expect(page.getByText(/Statement deleted, 3 transactions removed/)).toBeVisible({ timeout: 30000 });

      expect(await getAccountStatements(api, account.id)).toEqual([]);
      for (const id of ids) {
        const res = await api.GET('/api/v1/transactions/{id}', { params: { path: { id } } });
        expect(res.response.status).toBe(404);
      }
    });

    test('XLSX: the same flow works for an Excel file', async ({ page }) => {
      const api = makeApi(currentUser.cookie);
      const account = await createGenericAccount(api, { name: 'Excel Wallet' });
      await chooseAccount(page, account.name);
      await page.locator('input[type=file]').setInputFiles({
        name: 'wallet-oct.xlsx',
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        buffer: await genWalletXlsx(ROWS),
      });

      await expect(page.getByRole('button', { name: 'Preview import' })).toBeVisible({ timeout: 30000 });
      await pickSignedAmount(page);
      await page.getByRole('button', { name: 'Preview import' }).click();
      await page.getByRole('button', { name: 'Import transactions' }).click();
      await expect(page.getByText('Imported 3 new, matched 0, skipped 0 doubtful')).toBeVisible({ timeout: 30000 });
    });

    test('a second file with the same headers skips the Columns step and offers Change columns', async ({ page }) => {
      const api = makeApi(currentUser.cookie);
      const account = await createGenericAccount(api, { name: 'Saved Columns Wallet' });
      await chooseAccount(page, account.name);
      await page.locator('input[type=file]').setInputFiles(csv('wallet-oct.csv'));
      await expect(page.getByRole('button', { name: 'Preview import' })).toBeVisible({ timeout: 30000 });
      await pickSignedAmount(page);
      await page.getByRole('button', { name: 'Preview import' }).click();
      await page.getByRole('button', { name: 'Import transactions' }).click();
      await expect(page.getByText(/^Imported 3 new/)).toBeVisible({ timeout: 30000 });

      await page.getByRole('button', { name: 'Import another file' }).click();
      await page.locator('input[type=file]').setInputFiles(csv('wallet-nov.csv', [{ date: istToday(-1), note: 'Snack Bar', amount: -60 }]));
      await expect(page.getByRole('button', { name: 'Import transactions' })).toBeVisible({ timeout: 30000 });
      await expect(page.getByRole('button', { name: 'Preview import' })).toHaveCount(0);
      await page.getByRole('button', { name: 'Change columns' }).click();
      await expect(page.getByRole('button', { name: 'Preview import' })).toBeVisible();
    });

    test('a doubtful row is shown with its reason and skipped by the import', async ({ page }) => {
      const api = makeApi(currentUser.cookie);
      const account = await createGenericAccount(api, { name: 'Doubtful Wallet' });
      await chooseAccount(page, account.name);
      await page.locator('input[type=file]').setInputFiles(csv('wallet-odd.csv', [...ROWS, { date: istToday(-2), note: 'Mystery Row', amount: 'abc' }]));
      await expect(page.getByRole('button', { name: 'Preview import' })).toBeVisible({ timeout: 30000 });
      await pickSignedAmount(page);
      await page.getByRole('button', { name: 'Preview import' }).click();

      await expect(page.getByText('Mystery Row').filter({ visible: true }).first()).toBeVisible({ timeout: 30000 });
      await expect(page.getByText('Amount not recognised').filter({ visible: true }).first()).toBeVisible();
      await page.getByRole('button', { name: 'Import transactions' }).click();
      await expect(page.getByText('Imported 3 new, matched 0, skipped 1 doubtful')).toBeVisible({ timeout: 30000 });
    });

    test('the same file again says it is already imported and links the upload history', async ({ page }) => {
      const api = makeApi(currentUser.cookie);
      const account = await createGenericAccount(api, { name: 'Twice Table Wallet' });
      await chooseAccount(page, account.name);
      await page.locator('input[type=file]').setInputFiles(csv('wallet-oct.csv'));
      await expect(page.getByRole('button', { name: 'Preview import' })).toBeVisible({ timeout: 30000 });
      await pickSignedAmount(page);
      await page.getByRole('button', { name: 'Preview import' }).click();
      await page.getByRole('button', { name: 'Import transactions' }).click();
      await expect(page.getByText(/^Imported 3 new/)).toBeVisible({ timeout: 30000 });

      await page.getByRole('button', { name: 'Import another file' }).click();
      await page.locator('input[type=file]').setInputFiles(csv('wallet-oct-again.csv'));
      await expect(page.getByText('This file is already imported')).toBeVisible({ timeout: 30000 });
      await expect(page.getByRole('link', { name: 'View upload history' })).toHaveAttribute('href', new RegExp(`/accounts/${account.id}/statements`));
    });

    test('automatic detection keeps the statement upload', async ({ page }) => {
      await page.goto('/transactions/import');
      await expect(page.getByRole('button', { name: 'Upload & process' })).toBeDisabled();
      await expect(page.getByTestId('table-import')).toHaveCount(0);
    });
  });
}
