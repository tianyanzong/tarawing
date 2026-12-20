import { expect, test, type Page, type Route } from '@playwright/test';

const USER = { id: 'usr_member', name: 'Reader', email: 'reader@tarawing.app', role: 'normal', createdAt: '2026-12-01T00:00:00.000Z' };
const QR = 'data:image/png;base64,iVBORw0KGgo=';

const json = (route: Route, data: unknown, status = 200) => route.fulfill({
  status, contentType: 'application/json', body: JSON.stringify(status < 400 ? { data } : data),
});

const PLANS = {
  advanced: { monthlyCents: 899, yearlyCents: 8900 },
  vip: { monthlyCents: 1499, yearlyCents: 14900 },
};
const OFFER = {
  plans: PLANS,
  trialDays: 7,
  trialLevel: 'advanced',
  discounts: [
    { product: 'deep_insights_tarot', advanced: 40, vip: 50 },
    { product: 'consultation', advanced: 40, vip: 100 },
  ],
};
const PRICING = { spreads: { detail: 299, deepInsights: 599 }, membership: OFFER };
const NORMAL = { level: 'normal', endsAt: null, source: null, trialUsed: false, trialDays: 7, trialLevel: 'advanced', plans: PLANS };

async function signedIn(page: Page) {
  await page.addInitScript(() => window.localStorage.setItem('tarawing_token', 'preview-user-token'));
  await page.route('**/api/auth/me', (route) => json(route, USER));
}

test('a visitor sees the three levels and their prices', async ({ page }) => {
  await page.route('**/api/pricing', (route) => json(route, PRICING));
  await page.goto('/membership');

  await expect(page.getByRole('heading', { name: 'Membership' })).toBeVisible();
  for (const name of ['Normal', 'Advanced', 'VIP']) {
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
  }
  await expect(page.getByText('$89.00 a year')).toBeVisible();
  await expect(page.getByText('$14.99 a month')).toBeVisible();
  await expect(page.getByText('40% off Deep Insights: Tarot')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Sign in to start the free trial' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Buy/ })).toHaveCount(0);
});

test('the free trial starts once and shows when it ends', async ({ page }) => {
  let started = false;
  await signedIn(page);
  await page.route('**/api/pricing', (route) => json(route, PRICING));
  await page.route('**/api/membership', (route) => json(route, started
    ? { ...NORMAL, level: 'advanced', source: 'trial', trialUsed: true, endsAt: '2026-12-27T10:00:00.000Z' }
    : NORMAL));
  await page.route('**/api/membership/trial', (route) => { started = true; return json(route, {}); });

  await page.goto('/membership');
  await expect(page.getByText('You are on the Normal level.')).toBeVisible();
  await page.getByRole('button', { name: 'Start the 7-day free trial' }).click();

  await expect(page.getByText(/Advanced member until/)).toBeVisible();
  await expect(page.getByText('2026', { exact: false }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start the 7-day free trial' })).toHaveCount(0);
});

test('a yearly membership is bought like any manual payment', async ({ page }) => {
  let ordered: unknown;
  let submitted: unknown;
  await signedIn(page);
  await page.route('**/api/pricing', (route) => json(route, PRICING));
  await page.route('**/api/membership', (route) => json(route, { ...NORMAL, trialUsed: true }));
  await page.route('**/api/payment-methods', (route) => json(route, [{ id: 'pm_1', name: 'PayID', qrImage: QR, order: 0 }]));
  await page.route('**/api/membership/orders', (route) => {
    ordered = route.request().postDataJSON();
    return json(route, { id: 'ord_m1', amountCents: 14900, reference: 'TW-ME12BE34', status: 'pending' }, 201);
  });
  await page.route('**/api/orders/ord_m1/submit-payment', (route) => {
    submitted = route.request().postDataJSON();
    return json(route, { id: 'ord_m1', status: 'membership_tobepaid' });
  });

  await page.goto('/membership');
  await expect(page.getByRole('button', { name: 'Start the 7-day free trial' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Buy VIP, yearly' }).click();

  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('$149.00')).toBeVisible();
  await expect(dialog.getByText('TW-ME12BE34')).toBeVisible();
  await expect(dialog.getByText('VIP membership')).toBeVisible();
  await dialog.getByRole('button', { name: /submit/ }).click();

  await expect(page.getByText(/Payment submitted for order TW-ME12BE34/)).toBeVisible();
  expect(ordered).toEqual({ level: 'vip', period: 'yearly' });
  expect(submitted).toEqual({ paymentMethodId: 'pm_1' });
});

test('Deep Insights shows the member price beside the list price', async ({ page }) => {
  await signedIn(page);
  await page.route('**/api/readings/rd_member', (route) => json(route, {
    id: 'rd_member', type: 'holy_triangle', category: 'spreads', question: 'What now?', status: 'new',
    createdAt: '2026-12-01T00:00:00.000Z', owned: true, mine: true, resultBasic: { deck: 'tarot', cards: [] },
    simpleReport: 'Simple.', detailedUnlocked: false, detailedReport: null,
    deepInsights: { ordered: false, paid: false, ready: false, pending: false, submitted: false, report: null, orderId: null, orderStatus: null, reference: null, reviewNote: null },
    pricing: { deepInsightsCents: 359, listCents: 599, discountPercent: 40, level: 'advanced' },
  }));
  await page.route('**/api/settings', (route) => json(route, {}));
  await page.goto('/readings/rd_member');

  await expect(page.getByRole('button', { name: 'Get Deep Insights Report ($3.59)' })).toBeVisible();
  await expect(page.getByText('Advanced price, 40% off the list price of $5.99.')).toBeVisible();
});

test('a consultation waits for payment, which is made from the list', async ({ page }) => {
  let sent: unknown;
  let submitted = false;
  const rows: Array<Record<string, unknown>> = [];
  await signedIn(page);
  await page.route('**/api/settings', (route) => json(route, { consultationsEnabled: true }));
  await page.route('**/api/pricing', (route) => json(route, {
    ...PRICING, member: { level: 'normal', prices: [{ key: 'consultation', baseCents: 4900, cents: 4900, discountPercent: 0 }] },
  }));
  await page.route('**/api/payment-methods', (route) => json(route, [{ id: 'pm_1', name: 'PayID', qrImage: QR, order: 0 }]));
  await page.route('**/api/consultations', (route) => {
    if (route.request().method() !== 'POST') return json(route, rows);
    sent = route.request().postDataJSON();
    rows.unshift({
      id: 'cns_9', question: 'Should I move?', adminReply: null, status: 'awaiting_payment', orderId: 'ord_aaaaaaaa12345678',
      amountCents: 4900, orderStatus: 'pending', createdAt: '2026-12-02T00:00:00.000Z',
    });
    return json(route, { id: 'cns_9', orderId: 'ord_aaaaaaaa12345678', amountCents: 4900, status: 'awaiting_payment' }, 201);
  });
  await page.route('**/api/orders/ord_aaaaaaaa12345678', (route) => json(route, { id: 'ord_aaaaaaaa12345678', amountCents: 4900, reference: 'TW-12345678', status: 'pending' }));
  await page.route('**/api/orders/ord_aaaaaaaa12345678/submit-payment', (route) => {
    submitted = true;
    rows[0] = { ...rows[0], orderStatus: 'consultation_tobepaid' };
    return json(route, { id: 'ord_aaaaaaaa12345678', status: 'consultation_tobepaid' });
  });

  await page.goto('/consult');
  await expect(page.getByText(/A question costs \$49\.00/)).toBeVisible();
  await page.getByLabel('Your question').fill('Should I move?');
  await page.getByRole('button', { name: 'Send question' }).click();

  expect(sent).toEqual({ question: 'Should I move?' });
  await expect(page.getByText('Waiting for payment')).toBeVisible();
  await page.getByRole('button', { name: 'Pay $49.00' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('TW-12345678')).toBeVisible();
  await dialog.getByRole('button', { name: /submit/ }).click();

  await expect(page.getByText('Payment submitted. A reader sees your question once an admin has checked it.')).toBeVisible();
  expect(submitted).toBe(true);
});

const ADMIN = { id: 'adm_m', username: 'preview-admin', role: 'super', permissions: [], isSuper: true };
const PRODUCTS = [
  { key: 'deep_insights_tarot', label: 'Deep Insights: Tarot', baseCents: 999 },
  { key: 'consultation', label: 'Consultation (manual answer)', baseCents: 4900 },
];
const ADMIN_SETTINGS = {
  trialDays: 7, trialLevel: 'advanced', consultationCents: 4900, plans: PLANS,
  discounts: [
    { product: 'deep_insights_tarot', advanced: 40, vip: 50 },
    { product: 'consultation', advanced: 40, vip: 50 },
  ],
};

async function adminSignedIn(page: Page) {
  await page.addInitScript(() => window.localStorage.setItem('tarawing_admin_token', 'preview-admin-token'));
  await page.route('**/api/admin/me', (route) => json(route, ADMIN));
}

test('an admin changes a plan price and a discount, and it is still there after a reload', async ({ page }) => {
  let stored = structuredClone(ADMIN_SETTINGS);
  const saves: unknown[] = [];
  await adminSignedIn(page);
  await page.route('**/api/admin/membership', (route) => {
    if (route.request().method() === 'PUT') {
      stored = route.request().postDataJSON();
      saves.push(stored);
    }
    return json(route, { settings: stored, products: PRODUCTS });
  });

  await page.goto('/admin/membership');
  await page.getByLabel('Advanced yearly price').fill('99');
  await page.getByLabel('Consultation (manual answer): VIP discount').fill('100');
  await page.getByRole('button', { name: 'Save membership settings' }).click();
  await expect(page.getByText('Saved.')).toBeVisible();
  expect(saves).toHaveLength(1);
  expect((saves[0] as typeof ADMIN_SETTINGS).plans.advanced.yearlyCents).toBe(9900);
  expect((saves[0] as typeof ADMIN_SETTINGS).discounts.find((row) => row.product === 'consultation')).toEqual({ product: 'consultation', advanced: 40, vip: 100 });

  await page.reload();
  await expect(page.getByLabel('Advanced yearly price')).toHaveValue('99.00');
  await expect(page.getByLabel('Consultation (manual answer): VIP discount')).toHaveValue('100');
});

test('a value the server refuses is shown with its reason', async ({ page }) => {
  await adminSignedIn(page);
  await page.route('**/api/admin/membership', (route) => {
    if (route.request().method() === 'PUT') {
      return json(route, { error: 'Invalid request.', details: [{ path: 'discounts.0.vip', message: 'Too big: expected number to be <=100' }] }, 400);
    }
    return json(route, { settings: ADMIN_SETTINGS, products: PRODUCTS });
  });
  await page.goto('/admin/membership');
  await page.getByLabel('Deep Insights: Tarot: VIP discount').fill('101');
  await page.getByRole('button', { name: 'Save membership settings' }).click();
  await expect(page.locator('p.form-error')).toContainText('discounts.0.vip: Too big');
});

test('an admin gives a user a membership from the users page', async ({ page }) => {
  let sent: unknown;
  await adminSignedIn(page);
  await page.route('**/api/admin/users**', (route) => json(route, {
    nextCursor: null,
    items: [{ id: 'usr_gift', name: 'Gia', email: 'gia@example.test', role: 'normal', lastActive: null, createdAt: '2026-12-01T00:00:00.000Z', membershipLevel: 'normal', membershipEndsAt: null }],
  }));
  await page.route('**/api/admin/users/usr_gift/membership', (route) => { sent = route.request().postDataJSON(); return json(route, {}); });

  await page.goto('/admin/users');
  await page.getByRole('button', { name: 'Give membership' }).click();
  await page.getByLabel('Level').selectOption('vip');
  await page.getByLabel(/^Days/).fill('45');
  await page.getByRole('dialog').getByRole('button', { name: 'Give membership' }).click();

  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(sent).toEqual({ level: 'vip', days: 45 });
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test('the membership page fits the screen', async ({ page }) => {
    await signedIn(page);
    await page.route('**/api/pricing', (route) => json(route, PRICING));
    await page.route('**/api/membership', (route) => json(route, NORMAL));
    await page.goto('/membership');
    await expect(page.getByRole('heading', { name: 'VIP', exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const buy = page.getByRole('button', { name: 'Buy VIP, yearly' });
    await buy.scrollIntoViewIfNeeded();
    await expect(buy).toBeInViewport({ ratio: 1 });
  });

  test('the admin membership page is reached from the menu and fits the screen', async ({ page }) => {
    await adminSignedIn(page);
    await page.route('**/api/admin/stats', (route) => json(route, { totalUsers: 0, totalReadings: 0, paidOrders: 0, revenueCents: 0, readingsByType: [] }));
    await page.route('**/api/admin/membership', (route) => json(route, { settings: ADMIN_SETTINGS, products: PRODUCTS }));
    await page.goto('/admin');
    const link = page.getByRole('link', { name: 'Membership', exact: true });
    await expect(link).toBeHidden();
    await page.getByRole('button', { name: /Menu$/ }).click();
    await link.click();
    await expect(page.getByRole('heading', { name: 'Membership' })).toBeVisible();
    await expect(page.getByLabel('VIP yearly price')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
});
