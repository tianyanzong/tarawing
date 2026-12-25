import { expect, test, type Page, type Route } from '@playwright/test';

const json = (route: Route, status: number, body: unknown) => route.fulfill({
  status, contentType: 'application/json', body: JSON.stringify(body),
});
const counts = (used: number, unusable: number, failed: number, inputTokens: number, outputTokens: number) => ({
  used, unusable, failed, inputTokens, outputTokens,
});

async function signIn(page: Page, admin: Record<string, unknown>) {
  await page.addInitScript(() => window.localStorage.setItem('tarawing_admin_session', 'preview-admin-token'));
  await page.route('**/api/admin/me', (route) => json(route, 200, { data: { id: 'adm', username: 'preview', role: 'admin', isSuper: false, permissions: [], ...admin } }));
}

test('the AI usage page shows calls, tokens, models and the daily limit, on a phone too', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await signIn(page, { permissions: ['settings'] });
  await page.route('**/api/admin/ai-usage?*', (route) => {
    const days = Number(new URL(route.request().url()).searchParams.get('days'));
    if (days === 90) return json(route, 500, { error: 'Internal server error.' });
    return json(route, 200, { data: {
      days,
      series: [{ day: '2026-12-24', ...counts(0, 0, 0, 0, 0) }, { day: '2026-12-25', ...counts(3, 1, 2, 12000, 3400) }],
      totals: counts(3, 1, 2, 12000, 3400),
      models: [
        { provider: 'Main provider', model: 'model-a', ...counts(3, 1, 0, 12000, 3400) },
        { provider: null, model: 'model-b', ...counts(0, 0, 2, 0, 0) },
      ],
      limits: { siteUsed: 4, site: 200, account: 20 },
    } });
  });
  await page.goto('/admin/ai-usage');
  await expect(page.getByRole('heading', { name: 'AI usage', level: 1 })).toBeVisible();
  await expect(page.locator('.stat-value')).toHaveText(['6', '3', '12,000', '3,400', '4 of 200']);
  await expect(page.getByRole('row', { name: /Main provider model-a 3 1 0/ })).toBeVisible();
  await expect(page.getByRole('row', { name: /Removed provider model-b/ })).toBeVisible();
  await expect(page.getByRole('cell', { name: '2026-12-25' })).toBeVisible();
  await expect(page.getByRole('cell', { name: '2026-12-24' })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);

  await page.getByLabel('Range').selectOption('7');
  await expect(page.getByText('Calls, 7 days')).toBeVisible();
  await page.getByLabel('Range').selectOption('90');
  await expect(page.getByText('Internal server error.')).toBeVisible();
});

test('an admin without the settings permission is not offered the page', async ({ page }) => {
  await signIn(page, { permissions: ['orders'] });
  await page.route('**/api/admin/stats', (route) => json(route, 500, { error: 'Not needed.' }));
  await page.goto('/admin');
  await expect(page.getByRole('link', { name: 'Orders' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'AI usage' })).toHaveCount(0);
});
