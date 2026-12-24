import { expect, test, type Route } from '@playwright/test';

const json = (route: Route, data: unknown, status = 200) => route.fulfill({
  status, contentType: 'application/json', body: JSON.stringify(status < 400 ? { data } : data),
});
const ADA = {
  id: 'usr_a', name: 'Ada', email: 'ada@example.test', role: 'normal', lastActive: null,
  createdAt: '2026-12-01T00:00:00.000Z', membershipLevel: 'normal', membershipEndsAt: null,
};

test('a role that could not be changed says so, and the list shows the role that counts', async ({ page }) => {
  let refused = true;
  let role = 'normal';
  await page.addInitScript(() => window.localStorage.setItem('tarawing_admin_session', 'preview'));
  await page.route('**/api/admin/me', (route) => json(route, { id: 'adm_u', username: 'root', role: 'super', permissions: [], isSuper: true }));
  await page.route('**/api/admin/users?**', (route) => json(route, { items: [{ ...ADA, role }], nextCursor: null }));
  await page.route('**/api/admin/users/usr_a/role', (route) => {
    if (refused) return json(route, { error: 'User not found.' }, 404);
    role = route.request().postDataJSON().role;
    return json(route, { updated: true });
  });
  await page.goto('/admin/users');
  const select = page.getByLabel('Role for ada@example.test');
  await select.selectOption('banned_temp');
  await expect(page.getByText('User not found.')).toBeVisible();
  await expect(select).toHaveValue('normal');

  refused = false;
  await select.selectOption('banned_temp');
  await expect(select).toHaveValue('banned_temp');
  await expect(page.getByText('User not found.')).toHaveCount(0);
});
