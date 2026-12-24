import type { Page } from '@playwright/test';

import type { ApiClient } from '../fixtures/api';
import { expectStatus, makeApi } from '../fixtures/api';
import { type CreatedUser, createUser } from '../fixtures/auth';
import { loginContext } from '../fixtures/browser';
import { scriptLlm } from '../fixtures/control';
import { istToday } from '../fixtures/dates';
import type { Row } from '../fixtures/gen/statements';
import { expected, genCardPdf } from '../fixtures/gen/statements';
import { createCreditCard } from '../fixtures/seed/accounts';
import { ingestCardStatement } from '../fixtures/seed/nav';
import { seedCardBill } from '../fixtures/seed/obligations';
import { getStatement, uploadAndIngest } from '../fixtures/seed/statements';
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

const STATUS_WORD: Record<string, string> = { OPEN: 'Due', OVERDUE: 'Overdue' };

async function billsOf(api: ApiClient, query: Record<string, unknown> = {}) {
  const res = await api.GET('/api/v1/bills', { params: { query } });
  expectStatus(res, 200);
  return res.data!;
}

async function ingestPeriod(api: ApiClient, cardId: string, last4: string, periodStart: string, periodEnd: string, previousBalance: number, rows: Row[]) {
  const spec = {
    issuer: 'HDFC Bank',
    cardLast4: last4,
    statementDate: periodEnd,
    periodStart,
    periodEnd,
    previousBalance,
    paymentsReceived: 0,
    financeCharges: 0,
    creditLimit: 100000,
    rows,
  };
  const { result } = await uploadAndIngest(api, cardId, [{ filename: `card-${last4}-${periodEnd}.pdf`, buffer: await genCardPdf(spec) }]);
  expect(result, 'ingest produced a result').not.toBeNull();
  return spec;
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

  test('@mobile one card with one statement: hero, the card block and the spend section', async ({ page, isMobile }) => {
    test.slow();
    const api = makeApi(currentUser.cookie);
    const card = await createCreditCard(api, { name: 'Statements Card', last4: '7301' });
    await ingestCardStatement(api, card.id, '7301');
    const bill = (await billsOf(api, { accountId: card.id })).find((b) => b.statementId)!;
    const total = bill.totalAmountDue!;
    const minimum = bill.minimumAmountDue!;

    await page.goto('/statements');
    const hero = page.getByTestId('statements-hero');
    await expect(hero).toContainText('Still to pay');
    await expect(hero).toContainText(inr(bill.remainingAmount!));

    // Open or Overdue depends on the generated due date: read it from the bill.
    expect(Object.keys(STATUS_WORD)).toContain(bill.status);
    const block = blockOf(page, 'Statements Card');
    await expect(block).toHaveCount(1);
    await expect(block).toContainText('7301');
    await expect(block.getByText(STATUS_WORD[bill.status], { exact: true })).toBeVisible();
    await expect(block.getByText('Total due')).toBeVisible();
    await expect(block).toContainText(inr(total, true));
    await expect(block.getByText('Minimum due')).toBeVisible();
    await expect(block).toContainText(inr(minimum, true));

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

  test('@mobile two statements on one card: Purchases is compared with the earlier statement', async ({ page }) => {
    test.slow();
    const api = makeApi(currentUser.cookie);
    const card = await createCreditCard(api, { name: 'Compare Card', last4: '7302' });
    const first = await ingestPeriod(api, card.id, '7302', istToday(-62), istToday(-33), 0, [
      { date: istToday(-50), description: 'ALPHA STORE ONLINE', debit: 3000 },
      { date: istToday(-40), description: 'BRAVO CAFE', debit: 1000 },
    ]);
    const firstStatementId = (await billsOf(api, { accountId: card.id })).find((b) => b.statementId)!.statementId!;
    await ingestPeriod(api, card.id, '7302', istToday(-32), istToday(-3), expected(first).totalDue!, [
      { date: istToday(-20), description: 'CHARLIE FUEL STATION', debit: 2000 },
      { date: istToday(-10), description: 'DELTA BOOKS', debit: 500 },
    ]);
    const secondStatementId = (await billsOf(api, { accountId: card.id })).find((b) => b.statementId)!.statementId!;

    // What each statement carries as its purchases total: null when its summary line was not read.
    const purchasesOf = async (id: string) => (await getStatement(api, id)).cardDetails?.totalPurchases ?? null;
    const earlier = await purchasesOf(firstStatementId);
    const latest = await purchasesOf(secondStatementId);

    await page.goto('/statements');
    const block = blockOf(page, 'Compare Card');
    if (latest == null) {
      await expect(block.getByText('Purchases', { exact: true })).toHaveCount(0);
      return;
    }
    await expect(block.getByText('Purchases', { exact: true })).toBeVisible();
    await expect(block).toContainText(inr(latest, true));
    if (earlier == null) {
      await expect(block.getByText(/than the .* statement/)).toHaveCount(0);
      return;
    }
    const diff = latest - earlier;
    const line = diff === 0 ? `Same as the ${fullDate(istToday(-33))} statement` : `${inr(Math.abs(diff), true)} ${diff > 0 ? 'more' : 'less'} than the ${fullDate(istToday(-33))} statement`;
    await expect(block).toContainText(line);
  });

  test('@mobile Mark paid from the block menu turns it Paid and lowers Still to pay', async ({ page }) => {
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

    await markPaidFromMenu(page, 'Pay Card One');
    await expect(blockOf(page, 'Pay Card One').getByText(/^Paid on /)).toBeVisible();
    await expect(hero).toContainText(inr(both - remaining('Pay Card One')));
    await expect(blockOf(page, 'Pay Card Two').getByText('Due', { exact: true })).toBeVisible();
  });

  test('@mobile a statement with missing details shows Fill in, which opens the edit dialog', async ({ page }) => {
    test.slow();
    const api = makeApi(currentUser.cookie);
    const card = await createCreditCard(api, { name: 'Gap Card', last4: '7305' });
    const periodEnd = istToday(-3);
    const pdf = await genCardPdf({
      issuer: 'HDFC Bank',
      cardLast4: '7305',
      statementDate: periodEnd,
      periodStart: istToday(-32),
      periodEnd,
      previousBalance: 0,
      paymentsReceived: 0,
      financeCharges: 0,
      creditLimit: 100000,
      omitDueDate: true,
      rows: [
        { date: istToday(-20), description: 'AMAZON ONLINE SHOPPING', debit: 4500 },
        { date: periodEnd, description: 'RESTAURANT DINING', debit: 1500 },
      ],
    });
    await scriptLlm(api, 'statement-details', [{ json: {} }]);
    await uploadAndIngest(api, card.id, [{ filename: 'gap-7305.pdf', buffer: pdf }]);

    await page.goto('/statements');
    const block = blockOf(page, 'Gap Card');
    await expect(block.getByText(/Missing from this statement: .*due date/)).toBeVisible();
    await expect(async () => {
      await block.getByRole('button', { name: 'Fill in' }).click();
      await expect(page.getByRole('dialog', { name: 'Edit details' })).toBeVisible({ timeout: 2000 });
    }).toPass({ timeout: 15000 });
    await expect(page.getByRole('dialog', { name: 'Edit details' }).getByLabel('Due date')).toBeVisible();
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
