import { expect, test, type Page, type Route } from '@playwright/test';

const USER = { id: 'usr_c', email: 'c@example.test', name: 'Cee', role: 'normal' };
const json = (route: Route, data: unknown, status = 200) => route.fulfill({
  status, contentType: 'application/json', body: JSON.stringify(status < 400 ? { data } : { error: 'No.' }),
});
const localKeys = (page: Page) => page.evaluate(() => Object.keys(window.localStorage));
const signedOut = (page: Page) => page.getByRole('navigation').getByRole('link', { name: 'Sign in' });

test.beforeEach(async ({ page }) => {
  await page.route('**/api/readings**', (route) => json(route, { items: [], nextCursor: null }));
  await page.route('**/api/orders**', (route) => json(route, { items: [], nextCursor: null }));
  await page.route('**/api/auth/me', (route) => json(route, USER));
});

test('signing in keeps when it ends, and nothing that could sign somebody in', async ({ page }) => {
  const expiresAt = Date.now() + 3600e3;
  await page.route('**/api/auth/login', (route) => json(route, { user: USER, expiresAt }));
  await page.goto('/login');
  await page.getByLabel('Email').fill(USER.email);
  await page.getByLabel('Password').fill('a-password');
  const login = page.waitForRequest('**/api/auth/login');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  expect((await login).headers()['x-tarawing-client']).toBe('web');
  await expect(page).toHaveURL(/\/dashboard$/);
  expect(await page.evaluate(() => window.localStorage.getItem('tarawing_user_session'))).toBe(String(expiresAt));
  expect(await localKeys(page)).not.toContain('tarawing_token');
});

test('a token kept by an earlier version is thrown away', async ({ page }) => {
  await page.goto('/faq');
  await page.evaluate(() => { localStorage.setItem('tarawing_token', 'old'); localStorage.setItem('tarawing_admin_token', 'old'); });
  await page.reload();
  await expect(signedOut(page)).toBeVisible();
  await expect.poll(() => localKeys(page)).toEqual([]);
});

test('signing out ends the cookie too, and is tried again if the server was away', async ({ page }) => {
  let away = true;
  let ended = 0;
  await page.route('**/api/auth/logout', (route) => {
    if (away) return route.abort();
    ended += 1;
    return json(route, { signedOut: true });
  });
  await page.goto('/faq');
  await page.evaluate(() => window.localStorage.setItem('tarawing_user_session', 'preview'));
  await page.reload();
  const failed = page.waitForEvent('requestfailed', (request) => request.url().endsWith('/api/auth/logout'));
  await page.getByRole('button', { name: 'Logout' }).click();
  await expect(signedOut(page)).toBeVisible();
  await failed;
  away = false;
  await page.reload();
  await expect.poll(() => ended).toBe(1);
  await expect.poll(() => localKeys(page)).toEqual([]);
  await page.reload();
  await expect(signedOut(page)).toBeVisible();
  expect(ended).toBe(1);
});

test('one page asks for the site settings once', async ({ page }) => {
  let asked = 0;
  await page.route('**/api/settings', (route) => { asked += 1; return json(route, { consultationsEnabled: true }); });
  await page.goto('/consult');
  await expect(page.getByRole('navigation').getByRole('link', { name: 'Consult' })).toBeVisible();
  await expect(page.getByRole('main').or(page.locator('.container')).getByRole('link', { name: /sign in/i }).first()).toBeVisible();
  expect(asked).toBe(1);
});

test('an admin who handles orders sees the report queue, as the server allows', async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem('tarawing_admin_session', 'preview'));
  await page.route('**/api/admin/**', (route) => (route.request().url().endsWith('/me')
    ? json(route, { id: 'adm_o', username: 'orders', role: 'admin', permissions: ['orders'], isSuper: false }) : json(route, null, 500)));
  await page.goto('/admin/account');
  await expect(page.getByRole('link', { name: 'Orders', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Deep Insights Queue' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Readings', exact: true })).toHaveCount(0);
});

test('the home page does not claim that free reports are written without fixed wording', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('main, body').first()).not.toContainText(/not templated|written fresh/i);
});
