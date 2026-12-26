import { expect, test, type Page, type Route } from '@playwright/test';

const json = (route: Route, data: unknown, status = 200) => route.fulfill({
  status, contentType: 'application/json', body: JSON.stringify(status < 400 ? { data } : data),
});
const ROOT = { id: 'adm_root', username: 'root', role: 'super', permissions: [], isSuper: true };
const HELPER = { id: 'adm_h', username: 'helper', role: 'admin', status: 'enabled', permissions: ['settings'], twoFactor: true };

/** Answers like the server: without the right password nothing is changed. */
async function open(page: Page) {
  const done: string[] = [];
  await page.addInitScript(() => window.localStorage.setItem('tarawing_admin_session', 'preview'));
  await page.route('**/api/admin/me', (route) => json(route, ROOT));
  const guarded = (route: Route) => {
    const request = route.request();
    if (request.method() === 'GET') return json(route, [HELPER]);
    if (request.postDataJSON()?.currentPassword !== 'right') {
      return json(route, { error: 'That password is not correct.', details: { code: 'PASSWORD_REQUIRED' } }, 400);
    }
    done.push(`${request.method()} ${new URL(request.url()).pathname}`);
    return json(route, {});
  };
  await page.route('**/api/admin/admins', guarded);
  await page.route('**/api/admin/admins/**', guarded);
  await page.goto('/admin/admins');
  return done;
}

test('adding, resetting and deleting an admin each ask for your own password', async ({ page }) => {
  const done = await open(page);
  const dialog = page.getByRole('dialog');
  const confirm = async (password: string, action: string) => {
    await dialog.getByLabel('Your password').fill(password);
    await dialog.getByRole('button', { name: action, exact: true }).click();
  };

  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await confirm('wrong', 'Delete');
  await expect(dialog.getByText('That password is not correct.')).toBeVisible();
  expect(done).toEqual([]);
  await confirm('right', 'Delete');
  await expect(dialog).toHaveCount(0);

  await page.getByRole('button', { name: 'Reset 2FA' }).click();
  await confirm('right', 'Reset');
  await expect(dialog).toHaveCount(0);

  await page.getByLabel('Username').fill('second');
  await page.getByLabel(/^Password/).fill('second-password-1');
  await page.getByRole('button', { name: 'Create admin' }).click();
  await confirm('right', 'Create');
  await expect(dialog).toHaveCount(0);
  await expect(page.getByLabel('Username')).toHaveValue('');

  expect(done).toEqual([
    'DELETE /api/admin/admins/adm_h', 'POST /api/admin/admins/adm_h/reset-2fa', 'POST /api/admin/admins',
  ]);
});

test('the email templates can be read, but not changed, without being a super admin', async ({ page }) => {
  const at = '2026-12-01T00:00:00.000Z';
  await page.addInitScript(() => window.localStorage.setItem('tarawing_admin_session', 'preview'));
  await page.route('**/api/admin/me', (route) => json(route, { ...ROOT, role: 'admin', isSuper: false, permissions: ['settings'] }));
  await page.route('**/api/admin/settings', (route) => json(route, {
    siteName: 'Tarawing', tagline: 'T', supportEmail: 'a@b.test', donationEnabled: false, donationMessage: '',
    pricing: {}, aiMechanism: { autoGenerateOnPayment: false, endpoints: [] }, paymentMethods: [],
    smtp: { enabled: false, host: '', port: 587, secure: false, username: '', fromName: 'T', fromEmail: '', replyTo: '', publicSiteUrl: 'http://localhost:3300' },
    emailTemplates: [{ id: 'eml_1', name: 'Reset', kind: 'password_reset', status: 'enabled', subject: 'Reset it', body: 'Open {{action_url}}', createdAt: at, updatedAt: at }],
    pdfTemplates: [], freeformTemplates: [],
  }));
  await page.goto('/admin/settings');
  await page.getByRole('button', { name: 'Templates', exact: true }).click();
  await expect(page.getByText('Only a super admin can change the email templates.')).toBeVisible();
  await expect(page.getByLabel('Message')).toHaveValue('Open {{action_url}}');
  await expect(page.getByLabel('Message')).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Add email template' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Add PDF template' })).toBeEnabled();
});
