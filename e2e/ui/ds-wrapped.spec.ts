import { makeApi } from '../fixtures/api';
import { createUser } from '../fixtures/auth';
import { loginContext } from '../fixtures/browser';
import { istNow } from '../fixtures/dates';
import { seedWrapped } from '../fixtures/seed/wrapped';
import { expect, test } from '../fixtures/test';

const VIEWPORTS = [
  { name: 'desktop 1440px', width: 1440, height: 900 },
  { name: 'phone 390px', width: 390, height: 844 },
];

for (const viewport of VIEWPORTS) {
  test.describe(`/ds Wrapped, ${viewport.name} (@ui)`, () => {
    test('the Reports tab opens the latest year, and another year can be picked', async ({ context, request, page }) => {
      const user = await createUser(request, 'ui-ds-wrapped');
      await loginContext(context, user.cookie);
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      const { year } = await seedWrapped(makeApi(user.cookie));

      await page.goto('/reports');
      await page.getByRole('tab', { name: 'Wrapped' }).click();
      await page.waitForURL(/\/reports\/wrapped/);
      await expect(page.getByText(`Spending in ${year}`)).toBeVisible();
      await expect(page.getByText('₹4,400', { exact: true }).first()).toBeVisible();
      await expect(page.getByText('Where it went')).toBeVisible();
      await expect(page.getByText('Food', { exact: true }).first()).toBeVisible();
      await expect(page.getByText('Zxqv Delta')).toBeVisible();

      await page.screenshot({ path: test.info().outputPath(`wrapped-${viewport.width}.png`), fullPage: true });

      await page.getByRole('button', { name: String(year), exact: true }).click();
      await page.getByRole('option', { name: String(year - 1) }).click();
      await page.waitForURL(new RegExp(`year=${year - 1}`));
      await expect(page.getByText(`Spending in ${year - 1}`)).toBeVisible();
      await expect(page.getByText('₹600', { exact: true }).first()).toBeVisible();
      await expect(page.getByText('₹4,400', { exact: true })).toHaveCount(0);
    });

    test('a user with no transactions sees the empty message', async ({ context, request, page }) => {
      const user = await createUser(request, 'ui-ds-wrapped-empty');
      await loginContext(context, user.cookie);
      await page.setViewportSize({ width: viewport.width, height: viewport.height });

      await page.goto('/reports/wrapped');
      await expect(page.getByText(`No transactions in ${istNow().getUTCFullYear()}`)).toBeVisible();
    });
  });
}
