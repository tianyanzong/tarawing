import { expect, test, type Page, type Route } from '@playwright/test';

const ADMIN = { id: 'adm_phone', username: 'preview-admin', role: 'super', permissions: [], isSuper: true };
const json = (route: Route, data: unknown) => route.fulfill({
  status: 200, contentType: 'application/json', body: JSON.stringify({ data }),
});
const fitsScreen = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

test.use({ viewport: { width: 375, height: 812 } });

test('the site menu stays closed until asked for and closes on the next page', async ({ page }) => {
  await page.goto('/');
  const link = page.getByRole('navigation').getByRole('link', { name: 'Tarot', exact: true });
  await expect(link).toBeHidden();
  expect((await page.locator('.site-nav-outer').boundingBox())!.height).toBeLessThan(90);
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await link.click();
  await expect(page).toHaveURL(/\/tarot/);
  await expect(link).toBeHidden();
  expect(await fitsScreen(page)).toBe(true);
});

test('an order can be read and verified without scrolling sideways', async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem('tarawing_admin_session', 'preview-admin-token'));
  await page.route('**/api/admin/me', (route) => json(route, ADMIN));
  await page.route('**/api/admin/orders**', (route) => json(route, {
    nextCursor: null,
    items: [{
      id: 'ord_0123456789abcdef0123', userId: 'usr_1', userEmail: 'a.rather.long.address@example.test',
      productCode: 'deep_insights', amountCents: 4900, currency: 'USD', status: 'deep_insights_tobepaid',
      paymentMethodName: 'WeChat Pay', paymentReference: '20261215-998877',
      createdAt: '2026-12-15T01:00:00.000Z', submittedAt: '2026-12-15T01:05:00.000Z', readingId: 'rd_1',
    }],
  }));
  await page.goto('/admin/orders');
  await expect(page.getByRole('button', { name: 'Verify payment' })).toBeInViewport();
  expect(await fitsScreen(page)).toBe(true);
  const users = page.getByRole('link', { name: 'Users', exact: true });
  await expect(users).toBeHidden();
  await page.getByRole('button', { name: /Menu$/ }).click();
  await expect(users).toBeVisible();
});

test('admin sign-in asks for a code when the server does', async ({ page }) => {
  const sent: unknown[] = [];
  await page.route('**/api/admin/me', (route) => json(route, ADMIN));
  await page.route('**/api/admin/stats', (route) => json(route, { totalUsers: 0, totalReadings: 0, paidOrders: 0, revenueCents: 0, readingsByType: [] }));
  await page.route('**/api/admin/login', (route) => {
    const body = route.request().postDataJSON();
    sent.push(body);
    return json(route, body.code ? { expiresAt: 4102444800000 } : { step: 'code' });
  });
  await page.goto('/admin/login');
  await page.getByLabel('Username').fill('preview-admin');
  await page.getByLabel('Password').fill('preview-password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.getByLabel('Code from your app, or a recovery code').fill('123456');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/admin$/);
  expect(sent).toEqual([
    { username: 'preview-admin', password: 'preview-password' },
    { username: 'preview-admin', password: 'preview-password', code: '123456' },
  ]);
});

test('the membership levels stack on a phone without scrolling sideways', async ({ page }) => {
  await page.route('**/api/pricing', (route) => json(route, {
    membership: {
      plans: { advanced: { monthlyCents: 899, yearlyCents: 8900 }, vip: { monthlyCents: 1499, yearlyCents: 14900 } },
      trialDays: 7, trialLevel: 'advanced', discounts: [{ product: 'consultation', advanced: 40, vip: 50 }],
    },
  }));
  await page.goto('/membership');
  await expect(page.getByRole('heading', { name: 'VIP', exact: true })).toBeVisible();
  expect(await fitsScreen(page)).toBe(true);
});
