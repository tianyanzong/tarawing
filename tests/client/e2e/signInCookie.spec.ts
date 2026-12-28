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

test('a customer can sign out on every device', async ({ page }) => {
  let ended = 0;
  await page.addInitScript(() => { if (!sessionStorage.getItem('seen')) { sessionStorage.setItem('seen', '1'); localStorage.setItem('tarawing_user_session', 'preview'); } });
  await page.route('**/api/auth/me', (route) => json(route, USER));
  await page.route('**/api/auth/logout-everywhere', (route) => { ended += 1; return json(route, { signedOut: true }); });
  await page.goto('/dashboard?tab=account');
  await page.getByRole('button', { name: 'Account settings' }).click();
  await page.getByRole('button', { name: 'Sign out on every device' }).click();
  await expect(signedOut(page)).toBeVisible();
  const button = (await page.getByRole('main').getByRole('link', { name: 'Sign in' }).boundingBox())!;
  const footer = (await page.locator('.site-footer').boundingBox())!;
  expect(footer.y - (button.y + button.height), 'the button stands clear of the footer').toBeGreaterThan(40);
  expect(ended).toBe(1);
  expect(await localKeys(page)).not.toContain('tarawing_user_session');
});

test('a customer sees where they are signed in and can end one of them', async ({ page }) => {
  const rows = [
    { id: 'ses_1', device: 'Chrome on Windows', createdAt: '2026-12-27T08:00:00.000Z', lastSeenAt: '2026-12-28T08:00:00.000Z', current: true },
    { id: 'ses_2', device: 'Safari on iPhone', createdAt: '2026-12-20T08:00:00.000Z', lastSeenAt: '2026-12-21T08:00:00.000Z', current: false },
    { id: 'ses_3', device: 'Firefox on Linux', createdAt: '2026-12-19T08:00:00.000Z', lastSeenAt: '2026-12-19T08:00:00.000Z', current: false },
  ];
  const ended: string[] = [];
  await page.setViewportSize({ width: 375, height: 800 });
  await page.addInitScript(() => localStorage.setItem('tarawing_user_session', 'preview'));
  await page.route('**/api/auth/me', (route) => json(route, USER));
  await page.route('**/api/auth/sessions', (route) => json(route, rows));
  await page.route('**/api/auth/sessions/*', (route) => {
    ended.push(`${route.request().method()} ${route.request().url().split('/').pop()}`);
    return route.request().url().endsWith('ses_3') ? json(route, null, 500) : json(route, { signedOut: true });
  });
  await page.goto('/dashboard');
  await page.getByRole('button', { name: 'Account settings' }).click();
  const own = page.getByRole('row', { name: /Chrome on Windows/ });
  await expect(own.getByText('This browser')).toBeVisible();
  await expect(own.getByRole('button')).toHaveCount(0);

  await page.getByRole('button', { name: 'Sign out Safari on iPhone' }).click();
  await expect(page.getByRole('row', { name: /Safari on iPhone/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Sign out Firefox on Linux' }).click();
  await expect(page.getByText('No.', { exact: true })).toBeVisible();
  await expect(page.getByRole('row', { name: /Firefox on Linux/ })).toBeVisible();
  expect(ended).toEqual(['DELETE ses_2', 'DELETE ses_3']);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test('an admin can sign out on every device, and is told when it fails', async ({ page }) => {
  let away = true;
  await page.addInitScript(() => { if (!sessionStorage.getItem('seen')) { sessionStorage.setItem('seen', '1'); localStorage.setItem('tarawing_admin_session', 'preview'); } });
  await page.route('**/api/admin/**', (route) => {
    if (route.request().url().endsWith('/me')) return json(route, { id: 'adm_o', username: 'root', role: 'super', permissions: [], isSuper: true });
    if (route.request().url().endsWith('/logout-everywhere')) return away ? json(route, null, 500) : json(route, { signedOut: true });
    return json(route, {});
  });
  await page.goto('/admin/account');
  const button = page.getByRole('button', { name: 'Sign out on every device' });
  await button.click();
  await expect(page.getByText('No.', { exact: true })).toBeVisible();
  away = false;
  await button.click();
  await expect(page).toHaveURL(/\/admin\/login/);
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
