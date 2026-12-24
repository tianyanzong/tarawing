import { expect, test, type Route } from '@playwright/test';

const ADMIN = { id: 'adm_visits', username: 'preview-admin', role: 'super', permissions: [], isSuper: true };
const json = (route: Route, data: unknown) => route.fulfill({
  status: 200, contentType: 'application/json', body: JSON.stringify({ data }),
});

test('each page opened is counted once, with the referrer only on the first', async ({ page }) => {
  const sent: { path: string; referrer?: string }[] = [];
  await page.route('**/api/track', (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill({ status: 204 });
  });
  await page.goto('/faq', { headers: { referer: 'https://example.org/post' } });
  await expect.poll(() => sent.length).toBe(1);
  await page.getByRole('link', { name: 'Library' }).first().click();
  await expect(page).toHaveURL(/\/library/);
  await expect.poll(() => sent.length).toBe(2);
  expect(sent.map((view) => view.path)).toEqual(['/faq', '/library']);
  expect(sent[1].referrer).toBeUndefined();
});

test('admin pages are not counted', async ({ page }) => {
  let sent = 0;
  await page.route('**/api/track', (route) => { sent += 1; return route.fulfill({ status: 204 }); });
  await page.route('**/api/admin/me', (route) => json(route, ADMIN));
  await page.addInitScript(() => window.localStorage.setItem('tarawing_admin_session', 'preview-admin-token'));
  await page.route('**/api/admin/stats', (route) => json(route, { totalUsers: 0, totalReadings: 0, paidOrders: 0, revenueCents: 0, readingsByType: [] }));
  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
  await page.waitForTimeout(500);
  expect(sent).toBe(0);
});

test('the admin Visitors page shows totals, days, pages and the latest views', async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem('tarawing_admin_session', 'preview-admin-token'));
  await page.route('**/api/admin/me', (route) => json(route, ADMIN));
  const asked: string[] = [];
  await page.route('**/api/admin/visitors/summary?*', (route) => {
    const days = Number(new URL(route.request().url()).searchParams.get('days'));
    asked.push(String(days));
    const series = Array.from({ length: days }, (_, index) => ({
      day: `2026-12-${String(index + 1).padStart(2, '0')}`,
      views: index === days - 1 ? 12 : 3, visitors: index === days - 1 ? 5 : 2, signedInViews: 1,
    }));
    return json(route, {
      days, rawDays: 30, series,
      totals: { views: 12 + 3 * (days - 1), visitors: 5 + 2 * (days - 1), signedInViews: days },
      topPages: [{ path: '/tarot', views: 20, visitors: 9 }],
    });
  });
  await page.route('**/api/admin/visitors/recent', (route) => json(route, {
    days: 7, rawDays: 30,
    pages: [{ path: '/faq', views: 4, visitors: 3 }],
    referrers: [{ host: 'example.org', views: 2 }],
    devices: [{ device: 'mobile', views: 3 }],
    rows: [{ at: '2026-12-06T10:00:00.000Z', path: '/faq', referrer: 'example.org', device: 'mobile', signedIn: false, visitor: 'a1b2c3' }],
  }));
  await page.goto('/admin/visitors');
  await expect(page.getByRole('heading', { name: 'Visitors' })).toBeVisible();
  await expect(page.getByText('Views today')).toBeVisible();
  await expect(page.locator('.stat-value').first()).toHaveText('12');
  await expect(page.getByRole('cell', { name: '/tarot' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'example.org' }).first()).toBeVisible();
  await expect(page.getByRole('cell', { name: 'a1b2c3' })).toBeVisible();
  await expect(page.getByText('kept for 30 days')).toBeVisible();

  await page.getByLabel('Range').selectOption('7');
  await expect(page.getByText('Views, 7 days')).toBeVisible();
  expect(asked).toContain('7');
});
