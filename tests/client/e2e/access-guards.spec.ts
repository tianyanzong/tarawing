import { expect, test, type Page, type Route } from '@playwright/test';

const USER = { id: 'usr_guard', name: 'Reader', email: 'reader@tarawing.app', role: 'normal', createdAt: '2026-12-01T00:00:00.000Z' };
const QR = 'data:image/png;base64,iVBORw0KGgo=';
const json = (route: Route, data: unknown, status = 200) => route.fulfill({
  status, contentType: 'application/json', body: JSON.stringify(status < 400 ? { data } : data),
});
const SETTINGS = {
  siteName: 'Tarawing', tagline: '', donationEnabled: false, donationMessage: '', supportEmail: 'a@example.test',
  requireEmailVerification: false, pricing: {},
  adminNotifyEmail: 'owner@example.test',
  aiMechanism: {
    autoGenerateOnPayment: true,
    endpoints: [{ id: 'ai1', name: 'Main AI', adapter: 'openai', model: 'm', baseUrl: '', enabled: true, order: 0, hasApiKey: true }],
  },
  paymentMethods: [{ id: 'pm_1', name: 'PayID', enabled: true, qrImage: QR, order: 0 }],
  smtp: { enabled: false, host: '', port: 587, secure: false, username: '', fromName: 'T', fromEmail: '', replyTo: '', publicSiteUrl: 'http://localhost:3300' },
  emailTemplates: [], pdfTemplates: [], freeformTemplates: [],
};

async function admin(page: Page, isSuper: boolean) {
  await page.addInitScript(() => window.localStorage.setItem('tarawing_admin_session', 'preview'));
  await page.route('**/api/admin/me', (route) => json(route, {
    id: 'adm', username: 'a', role: isSuper ? 'super' : 'admin', permissions: isSuper ? [] : ['settings'], isSuper,
  }));
}

async function signedIn(page: Page) {
  await page.addInitScript(() => window.localStorage.setItem('tarawing_user_session', 'preview-user-token'));
  await page.route('**/api/auth/me', (route) => json(route, USER));
}

test('a super admin is asked for the password when payments change', async ({ page }) => {
  const sent: Record<string, unknown>[] = [];
  await admin(page, true);
  await page.route('**/api/admin/settings', (route) => {
    if (route.request().method() !== 'PUT') return json(route, SETTINGS);
    const body = route.request().postDataJSON();
    sent.push(body);
    if (body.currentPassword === 'right-password') return json(route, { settings: SETTINGS });
    return json(route, { error: 'Enter your password to save this change.', details: { code: 'PASSWORD_REQUIRED' } }, 400);
  });
  await page.goto('/admin/settings');
  await page.getByRole('button', { name: 'Payment methods', exact: true }).click();
  await page.getByLabel('Payment method name').fill('PayID two');
  await expect(page.getByLabel('Your password')).toHaveCount(0);
  await page.getByRole('button', { name: 'Save settings' }).click();

  await page.getByLabel('Your password').fill('right-password');
  await page.getByRole('button', { name: 'Save settings' }).click();
  await expect(page.getByText('Saved.')).toBeVisible();
  await expect(page.getByLabel('Your password')).toHaveCount(0);
  expect(sent).toHaveLength(2);
  expect(sent[0].currentPassword).toBeUndefined();
});

test('an admin who is not a super admin sees payments, AI and email settings but cannot edit them', async ({ page }) => {
  await admin(page, false);
  await page.route('**/api/admin/settings', (route) => json(route, SETTINGS));
  await page.goto('/admin/settings');
  await page.getByRole('button', { name: 'Payment methods', exact: true }).click();
  await expect(page.getByText('Only a super admin can change payment methods.')).toBeVisible();
  await expect(page.getByLabel('Payment method name')).toBeDisabled();
  await page.getByRole('button', { name: 'AI mechanism', exact: true }).click();
  await expect(page.getByText('Only a super admin can change the AI providers.')).toBeVisible();
  await expect(page.getByLabel('Base URL')).toBeDisabled();
  await expect(page.getByLabel('Add provider')).toBeDisabled();
  await expect(page.getByLabel(/^Draft with AI/)).toBeEnabled();
  await page.getByRole('button', { name: 'General', exact: true }).click();
  await expect(page.getByLabel(/^Notify this address/)).toBeDisabled();
  await expect(page.getByLabel('Site name')).toBeEnabled();
  await page.getByRole('button', { name: 'Features', exact: true }).click();
  await expect(page.getByText('Only a super admin can change the email server settings.')).toBeVisible();
  await expect(page.getByLabel('SMTP host')).toBeDisabled();
  await expect(page.getByLabel('Public site URL')).toBeDisabled();
  await expect(page.getByLabel('Require email verification before login')).toBeEnabled();
});

test('the free trial asks for a confirmed email and can send the link again', async ({ page }) => {
  const plans = { advanced: { monthlyCents: 899, yearlyCents: 8900 }, vip: { monthlyCents: 1499, yearlyCents: 14900 } };
  let confirmed = false;
  let asked: unknown;
  await signedIn(page);
  await page.route('**/api/pricing', (route) => json(route, { membership: { plans, trialDays: 7, trialLevel: 'advanced', detailFreeDays: 30, discounts: [] } }));
  await page.route('**/api/membership', (route) => json(route, {
    level: 'normal', endsAt: null, source: null, trialUsed: false, trialNeedsEmail: !confirmed, trialDays: 7, trialLevel: 'advanced',
    plans, periods: [], autoRenews: false, trialDaysLeft: null,
  }));
  await page.route('**/api/auth/resend-verification', (route) => { asked = route.request().postDataJSON(); return json(route, { ok: true }); });

  await page.goto('/membership');
  await expect(page.getByText(/Confirm your email address \(reader@tarawing\.app\) to start the free trial/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start the 7-day free trial' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Send the link again' }).click();
  await expect(page.getByText('A new link is on its way.')).toBeVisible();
  expect(asked).toEqual({ email: 'reader@tarawing.app' });

  confirmed = true;
  await page.getByRole('button', { name: 'I have confirmed it' }).click();
  await expect(page.getByRole('button', { name: 'Start the 7-day free trial' })).toBeVisible();
});

test('a detailed report is free after confirming the email, or can be bought now', async ({ page }) => {
  let tier: unknown;
  await signedIn(page);
  const deep = { ordered: false, paid: false, ready: false, pending: false, submitted: false, report: null, orderId: null, orderStatus: null, reference: null, reviewNote: null };
  await page.route('**/api/readings/rd_guard', (route) => json(route, {
    id: 'rd_guard', type: 'holy_triangle', category: 'spreads', question: 'What now?', status: 'new',
    createdAt: '2026-12-01T00:00:00.000Z', owned: true, mine: true, resultBasic: { deck: 'tarot', cards: [] },
    simpleReport: 'Simple.', detailedUnlocked: false, detailedReport: null, deepInsights: deep,
    pricing: {
      deepInsightsCents: 599, listCents: 599, discountPercent: 0, level: 'normal',
      detailCents: 299, detailFree: false, detailNeedsEmail: true, detailFreeUntil: '2027-01-01T00:00:00.000Z',
    },
  }));
  await page.route('**/api/payment-methods', (route) => json(route, [{ id: 'pm_1', name: 'PayID', qrImage: QR, order: 0 }]));
  await page.route('**/api/orders', (route) => { tier = route.request().postDataJSON().tier; return json(route, { id: 'ord_1', amountCents: 299, reference: 'TW-AB12CD34' }); });

  await page.goto('/readings/rd_guard');
  await expect(page.getByText(/Confirm your email address \(reader@tarawing\.app\) to read this report free/)).toBeVisible();
  await page.getByRole('button', { name: 'Get the Detailed Report ($2.99)' }).click();
  await expect(page.getByRole('dialog').getByText('TW-AB12CD34')).toBeVisible();
  expect(tier).toBe('detail');
});
