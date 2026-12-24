import type { Page } from '@playwright/test';

import type { ApiClient } from '../fixtures/api';
import { expectStatus, makeApi } from '../fixtures/api';
import { type CreatedUser, createUser } from '../fixtures/auth';
import { loginContext } from '../fixtures/browser';
import { istToday } from '../fixtures/dates';
import type { Row } from '../fixtures/gen/statements';
import { createCreditCard } from '../fixtures/seed/accounts';
import { ingestCardStatement } from '../fixtures/seed/nav';
import { seedCardBill } from '../fixtures/seed/obligations';
import { expect, test } from '../fixtures/test';
import { expectToast } from '../fixtures/ui';

/** ₹6,000 (whole rupees, as sums read) or ₹6,000.00 (paise, as single amounts read). */
const inr = (n: number, paise = false) =>
  `₹${n.toLocaleString('en-IN', { minimumFractionDigits: paise ? 2 : 0, maximumFractionDigits: paise ? 2 : 0 })}`;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "4 Oct 26", the page's full date form. */
const fullDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${String(y).slice(2)}`;
};

/** The block's one status line, as written: "Due 28 Dec 26" or "Overdue · due 19 Dec 26". */
const statusLine = (status: string, dueDate: string) => (status === 'OVERDUE' ? `Overdue · due ${fullDate(dueDate)}` : `Due ${fullDate(dueDate)}`);

/** Seven distinct debits: only the five largest show in the block. */
const TOP_ROWS: Row[] = [
  { date: istToday(-28), description: 'ALPHA STORE ONLINE', debit: 4500.25 },
  { date: istToday(-26), description: 'BRAVO CAFE', debit: 1500 },
  { date: istToday(-24), description: 'CHARLIE FUEL STATION', debit: 900.5 },
  { date: istToday(-22), description: 'DELTA BOOKS', debit: 250 },
  { date: istToday(-20), description: 'ECHO ELECTRONICS', debit: 3200 },
  { date: istToday(-18), description: 'FOXTROT PHARMACY', debit: 700 },
  { date: istToday(-16), description: 'GOLF TRAVEL DESK', debit: 2100 },
];

async function billsOf(api: ApiClient, query: Record<string, unknown> = {}) {
  const res = await api.GET('/api/v1/bills', { params: { query } });
  expectStatus(res, 200);
  return res.data!;
}

async function closeCard(api: ApiClient, id: string) {
  expectStatus(await api.POST('/api/v1/accounts/{id}/close', { params: { path: { id } }, body: { closedOn: istToday(-1) } }), 200);
}

const blockOf = (page: Page, cardName: string) => page.getByTestId('statement-block').filter({ hasText: cardName });

async function markPaidFromMenu(page: Page, cardName: string) {
  await blockOf(page, cardName).getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Mark paid' }).click();
  const dialog = page.getByRole('dialog', { name: 'Mark bill as paid' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText(cardName);
  await dialog.getByRole('button', { name: 'Mark paid' }).click();
  await expectToast(page, 'Bill marked as paid');
}

test.describe('Statements page UI (@ui)', () => {
  let currentUser: CreatedUser;

  test.beforeEach(async ({ context, request }) => {
    currentUser = await createUser(request, 'ui-ds-statements');
    await loginContext(context, currentUser.cookie);
  });

  test('desktop: the rail Statements link opens /statements', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/home');
    await page.locator('nav.w-container-xs').getByRole('link', { name: 'Statements', exact: true }).click();
    await expect(page).toHaveURL(/\/statements$/);
    await expect(page).toHaveTitle('Statements · FinanceOS');
  });

  test('@mobile-only phone: the More sheet Statements link opens /statements', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/home');
    await page.locator('nav.desk\\:hidden').getByRole('tab', { name: 'Menu' }).click();
    const sheet = page.getByRole('dialog', { name: 'Menu' });
    await expect(sheet).toBeVisible();
    await sheet.getByRole('link', { name: 'Statements', exact: true }).click();
    await expect(page).toHaveURL(/\/statements$/);
    await expect(page).toHaveTitle('Statements · FinanceOS');
  });

  test('@mobile a user with no card statements sees the empty state', async ({ page }) => {
    await page.goto('/statements');
    await expect(page).toHaveTitle('Statements · FinanceOS');
    await expect(page.getByText('No card statements yet')).toBeVisible();
    await expect(page.getByText('Statements appear here once a credit card statement is imported.')).toBeVisible();
    await expect(page.getByText('Still to pay')).toHaveCount(0);
  });

  test('@mobile one card with one statement: hero, the slim card block and the spend section', async ({ page, isMobile }) => {
    test.slow();
    const api = makeApi(currentUser.cookie);
    const card = await createCreditCard(api, { name: 'Statements Card', last4: '7301' });
    await ingestCardStatement(api, card.id, '7301');
    const bill = (await billsOf(api, { accountId: card.id })).find((b) => b.statementId)!;
    const total = bill.totalAmountDue!;

    await page.goto('/statements');
    const hero = page.getByTestId('statements-hero');
    await expect(hero).toContainText('Still to pay');
    await expect(hero).toContainText(inr(bill.remainingAmount!));

    // Open or Overdue depends on the generated due date: read it from the bill.
    expect(['OPEN', 'OVERDUE']).toContain(bill.status);
    const block = blockOf(page, 'Statements Card');
    await expect(block).toHaveCount(1);
    await expect(block).toContainText('7301');
    await expect(block).toContainText(statusLine(bill.status, bill.paymentDueDate!));
    await expect(block.getByText('Total due')).toBeVisible();
    await expect(block).toContainText(inr(total, true));
    await expect(block.getByText('Credits received')).toBeVisible();
    await expect(block.getByText('Remaining', { exact: true })).toBeVisible();
    await expect(block).toContainText(inr(bill.remainingAmount!, true));
    for (const gone of ['Minimum due', 'Purchases', 'Previous balance', 'Payments received', 'Fill in']) {
      await expect(block.getByText(gone)).toHaveCount(0);
    }

    const spend = page.locator('section', { has: page.getByRole('heading', { name: 'Spend by category' }) });
    await expect(spend).toBeVisible();
    // The share column is desktop-only: the phone table shows the category and its amount.
    const summary = await api.GET('/api/v1/bills/spend-summary', { params: { query: { statementIds: [bill.statementId!] } } });
    expectStatus(summary, 200);
    const top = summary.data!.categories[0];
    await expect(spend.getByText(top.name, { exact: true }).first()).toBeVisible();
    await expect(spend.getByText(inr(top.total), { exact: true }).first()).toBeVisible();
    if (!isMobile) await expect(spend.getByText(/\d+%/).first()).toBeVisible();
    await expect(spend.getByText('Largest transactions')).toBeVisible();
    await expect(spend.getByText(/AMAZON ONLINE SHOPPING/i).first()).toBeVisible();
    await expect(spend).toContainText(inr(4500, true));
  });

  test('@mobile a block lists its five largest debits in amount order with paise, and no more', async ({ page }) => {
    test.slow();
    const api = makeApi(currentUser.cookie);
    const card = await createCreditCard(api, { name: 'Top Card', last4: '7302' });
    await ingestCardStatement(api, card.id, '7302', TOP_ROWS);
    const ranked = [...TOP_ROWS].sort((x, y) => y.debit! - x.debit!);

    await page.goto('/statements');
    const block = blockOf(page, 'Top Card');
    await expect(block.getByText('Top transactions')).toBeVisible();
    await expect(block.getByText(inr(ranked[0].debit!, true), { exact: true })).toBeVisible();
    const text = (await block.textContent()) ?? '';
    const at = ranked.slice(0, 5).map((r) => text.indexOf(inr(r.debit!, true)));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect(at).toEqual([...at].sort((x, y) => x - y));
    for (const r of ranked.slice(5)) await expect(block.getByText(inr(r.debit!, true), { exact: true })).toHaveCount(0);
    await expect(block.getByText(/ALPHA STORE ONLINE/i)).toBeVisible();
    await expect(block.getByText(/GOLF TRAVEL DESK/i)).toBeVisible();
    await expect(block.getByText(/DELTA BOOKS/i)).toHaveCount(0);
  });

  test('@mobile a card with no statement is not shown', async ({ page }) => {
    test.slow();
    const api = makeApi(currentUser.cookie);
    await createCreditCard(api, { name: 'Empty Card', last4: '7310' });
    const card = await createCreditCard(api, { name: 'Filled Card', last4: '7311' });
    await ingestCardStatement(api, card.id, '7311');

    await page.goto('/statements');
    await expect(blockOf(page, 'Filled Card')).toHaveCount(1);
    await expect(page.getByTestId('statement-block')).toHaveCount(1);
    await expect(page.getByText('Empty Card')).toHaveCount(0);
    await expect(page.getByText('Awaiting statement')).toHaveCount(0);
  });

  test('@mobile Mark paid from the block menu turns it Paid, fills Credits received, zeroes Remaining and lowers Still to pay', async ({ page }) => {
    test.slow();
    const api = makeApi(currentUser.cookie);
    await seedCardBill(api, { name: 'Pay Card One', last4: '7303', dueInDays: 2 });
    await seedCardBill(api, { name: 'Pay Card Two', last4: '7304', dueInDays: 5 });
    const bills = await billsOf(api);
    const remaining = (name: string) => bills.find((b) => b.accountName === name)!.remainingAmount!;
    const both = remaining('Pay Card One') + remaining('Pay Card Two');

    await page.goto('/statements');
    const hero = page.getByTestId('statements-hero');
    await expect(hero).toContainText(inr(both));

    const one = blockOf(page, 'Pay Card One');
    await expect(one).toContainText(inr(remaining('Pay Card One'), true));
    await markPaidFromMenu(page, 'Pay Card One');
    await expect(one.getByText('Paid', { exact: true })).toBeVisible();
    await expect(one.getByText('Remaining', { exact: true })).toBeVisible();
    await expect(one).toContainText(inr(0, true));
    await expect(one).toContainText(inr(remaining('Pay Card One'), true));
    await expect(hero).toContainText(inr(both - remaining('Pay Card One')));
    await expect(blockOf(page, 'Pay Card Two')).toContainText(/^.*Due \d/);
  });

  test('@mobile Edit details from the block menu opens the edit dialog', async ({ page }) => {
    test.slow();
    const api = makeApi(currentUser.cookie);
    const card = await createCreditCard(api, { name: 'Edit Card', last4: '7305' });
    await ingestCardStatement(api, card.id, '7305');

    await page.goto('/statements');
    const block = blockOf(page, 'Edit Card');
    await block.getByRole('button', { name: 'More actions' }).click();
    await page.getByRole('menuitem', { name: 'Edit details' }).click();
    const dialog = page.getByRole('dialog', { name: 'Edit details' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel('Due date')).toBeVisible();
  });

  test('@mobile a closed card with an unpaid bill is listed as Closed, and gone once paid and reloaded', async ({ page }) => {
    test.slow();
    const api = makeApi(currentUser.cookie);
    const open = await createCreditCard(api, { name: 'Still Open Card', last4: '7306' });
    const closed = await createCreditCard(api, { name: 'Closed Owing Card', last4: '7307' });
    await ingestCardStatement(api, open.id, '7306');
    await ingestCardStatement(api, closed.id, '7307');
    await closeCard(api, closed.id);

    await page.goto('/statements');
    await expect(blockOf(page, 'Still Open Card')).toHaveCount(1);
    await expect(blockOf(page, 'Still Open Card').getByText('Closed', { exact: true })).toHaveCount(0);
    const closedBlock = blockOf(page, 'Closed Owing Card');
    await expect(closedBlock).toHaveCount(1);
    await expect(closedBlock.getByText('Closed', { exact: true })).toBeVisible();
    await expect(closedBlock.getByText('Remaining', { exact: true })).toBeVisible();

    await markPaidFromMenu(page, 'Closed Owing Card');
    await page.reload();
    await expect(blockOf(page, 'Still Open Card')).toHaveCount(1);
    await expect(blockOf(page, 'Closed Owing Card')).toHaveCount(0);
  });

  test('@mobile View statements in a block goes to that card’s statements page', async ({ page }) => {
    test.slow();
    const api = makeApi(currentUser.cookie);
    const card = await createCreditCard(api, { name: 'Link Card', last4: '7308' });
    await ingestCardStatement(api, card.id, '7308');

    await page.goto('/statements');
    await blockOf(page, 'Link Card').getByRole('link', { name: 'View statements' }).click();
    await expect(page).toHaveURL(new RegExp(`/accounts/${card.id}/statements`));
  });

  test('@mobile single amounts in a block show paise, the hero total shows whole rupees', async ({ page }) => {
    test.slow();
    const api = makeApi(currentUser.cookie);
    const card = await createCreditCard(api, { name: 'Format Card', last4: '7309' });
    await ingestCardStatement(api, card.id, '7309');
    const bill = (await billsOf(api, { accountId: card.id })).find((b) => b.statementId)!;

    await page.goto('/statements');
    await expect(blockOf(page, 'Format Card')).toContainText(inr(bill.totalAmountDue!, true));
    const hero = page.getByTestId('statements-hero');
    await expect(hero).toContainText(inr(bill.remainingAmount!));
    await expect(hero).not.toContainText(inr(bill.remainingAmount!, true));
  });
});
