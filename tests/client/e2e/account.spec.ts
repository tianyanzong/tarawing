import { expect, test, type Page, type Route } from '@playwright/test';

const USER = { id: 'usr_account', name: 'Reader', email: 'reader@tarawing.app', role: 'normal', createdAt: '2026-11-29T00:00:00.000Z' };
const json = (route: Route, status: number, body: unknown) => route.fulfill({
  status, contentType: 'application/json', body: JSON.stringify(body),
});

async function openAccountTab(page: Page) {
  const sent: Array<{ currentPassword: string }> = [];
  await page.route('**/api/**', (route) => json(route, 200, { data: [] }));
  await page.route('**/api/auth/me', (route) => json(route, 200, { data: USER }));
  await page.route('**/api/auth/export', (route) => json(route, 200, { data: { profile: USER } }));
  await page.route('**/api/auth/delete-account', (route) => {
    const body = route.request().postDataJSON();
    sent.push(body);
    return body.currentPassword === 'right-password'
      ? json(route, 200, { data: { deleted: true } })
      : json(route, 400, { error: 'Current password is incorrect.' });
  });
  await page.addInitScript(() => {
    if (!window.sessionStorage.getItem('seeded')) {
      window.sessionStorage.setItem('seeded', '1');
      window.localStorage.setItem('tarawing_user_session', 'preview-user-token');
    }
  });
  await page.goto('/dashboard');
  await page.getByRole('button', { name: /account/i }).click();
  return sent;
}

test('the account data can be downloaded', async ({ page }) => {
  await openAccountTab(page);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download my data' }).click();
  expect((await download).suggestedFilename()).toBe('tarawing-data.json');
});

test('deleting asks for the password, then signs out and goes home', async ({ page }) => {
  const sent = await openAccountTab(page);
  await page.getByRole('button', { name: 'Delete my account' }).click();
  expect(sent).toHaveLength(0);

  const password = page.getByLabel('Current password, to delete your account');
  await password.fill('wrong-password');
  await page.getByRole('button', { name: 'Delete for good' }).click();
  await expect(page.getByText('Current password is incorrect.')).toBeVisible();

  await password.fill('right-password');
  await page.getByRole('button', { name: 'Delete for good' }).click();
  await expect(page).toHaveURL(/\/$/);
  expect(await page.evaluate(() => window.localStorage.getItem('tarawing_user_session'))).toBeNull();
});
