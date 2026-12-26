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
  detailFreeDays: 30,
  discounts: [
    { product: 'deep_insights_tarot', advanced: 40, vip: 50 },
    { product: 'consultation', advanced: 40, vip: 100 },
    { product: 'detail', advanced: 40, vip: 100 },
  ],
};
const PRICING = { spreads: { detail: 299, deepInsights: 599 }, membership: OFFER };
const NORMAL = { level: 'normal', endsAt: null, source: null, trialUsed: false, trialDays: 7, trialLevel: 'advanced', plans: PLANS, periods: [], autoRenews: false, trialDaysLeft: null };

async function signedIn(page: Page) {
  await page.addInitScript(() => window.localStorage.setItem('tarawing_user_session', 'preview-user-token'));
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
  await expect(page.getByText('40% off detailed reports')).toBeVisible();
  await expect(page.getByText('Free: a consultation, detailed reports')).toBeVisible();
  await expect(page.getByText('Detailed reports are free for your first 30 days, then bought one by one')).toBeVisible();
  await expect(page.getByText('Free simple and detailed reports')).toHaveCount(0);
  await expect(page.getByText("Simple reports are free for everyone. Detailed reports are free for a new account's first 30 days.")).toBeVisible();
  await expect(page.getByText('The free reports stay free for everyone')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Sign in to start the free trial' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Buy/ })).toHaveCount(0);
});

test('with no free days the top line says detailed reports are bought', async ({ page }) => {
  await page.route('**/api/pricing', (route) => json(route, { ...PRICING, membership: { ...OFFER, detailFreeDays: 0 } }));
  await page.goto('/membership');

  await expect(page.getByText('Simple reports are free for everyone. Detailed reports are bought one by one.')).toBeVisible();
});

test('a member sees their periods and whether the card renews them', async ({ page }) => {
  await signedIn(page);
  await page.route('**/api/pricing', (route) => json(route, PRICING));
  await page.route('**/api/membership', (route) => json(route, {
    ...NORMAL, level: 'vip', source: 'purchase', trialUsed: true, autoRenews: true, endsAt: '2027-01-20T10:00:00.000Z',
    periods: [
      { level: 'vip', source: 'purchase', startsAt: '2026-12-21T10:00:00.000Z', endsAt: '2027-01-20T10:00:00.000Z', current: true, cardRenewal: true },
      { level: 'advanced', source: 'trial', startsAt: '2026-12-01T10:00:00.000Z', endsAt: '2026-12-08T10:00:00.000Z', current: false, cardRenewal: false },
    ],
  }));

  await page.goto('/membership');
  await expect(page.getByRole('heading', { name: 'Your membership' })).toBeVisible();
  await expect(page.getByText('Your card subscription renews this membership automatically, at the price you subscribed at.')).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Free trial' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Bought' })).toBeVisible();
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

test('a member in a trial is told how many days are left', async ({ page }) => {
  await signedIn(page);
  await page.route('**/api/pricing', (route) => json(route, PRICING));
  await page.route('**/api/membership', (route) => json(route, {
    ...NORMAL, level: 'advanced', source: 'trial', trialUsed: true, trialDaysLeft: 2, endsAt: '2026-12-27T10:00:00.000Z',
  }));
  await page.goto('/membership');
  await expect(page.getByText('Your trial has 2 days left. Choose a plan below to keep your savings.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Buy Advanced, yearly' })).toBeVisible();
});

test('a member who is not in a trial sees no trial countdown', async ({ page }) => {
  await signedIn(page);
  await page.route('**/api/pricing', (route) => json(route, PRICING));
  await page.route('**/api/membership', (route) => json(route, NORMAL));
  await page.goto('/membership');
  await expect(page.getByText(/Your trial has/)).toHaveCount(0);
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

test('a membership can be paid by card, and a card subscription is managed on Stripe', async ({ page }) => {
  let checkout = 0;
  await signedIn(page);
  await page.route('**/api/pricing', (route) => json(route, { ...PRICING, cardPayments: true }));
  await page.route('**/api/membership', (route) => json(route, { ...NORMAL, trialUsed: true }));
  await page.route('**/api/payment-methods', (route) => json(route, []));
  await page.route('**/api/membership/orders', (route) => json(route, { id: 'ord_c1', amountCents: 8900, reference: 'TW-CARD0001', status: 'pending' }, 201));
  await page.route('**/api/orders/ord_c1/checkout', (route) => { checkout += 1; return json(route, { url: 'https://checkout.stripe.test/cs_m' }); });
  await page.route('https://checkout.stripe.test/**', (route) => route.fulfill({ contentType: 'text/html', body: '<h1>Stripe page</h1>' }));

  await page.goto('/membership');
  await page.getByRole('button', { name: 'Buy Advanced, yearly' }).click();
  // With no QR code set up the card is the way to pay, and it says so.
  await expect(page.getByRole('dialog').getByText('No payment methods')).toHaveCount(0);
  // A card subscription keeps the price it was bought at.
  await expect(page.getByRole('dialog')).toContainText('Paid by card, it renews at this same price until you cancel.');
  await page.getByRole('dialog').getByRole('button', { name: 'Pay by card' }).click();
  await expect(page.getByRole('heading', { name: 'Stripe page' })).toBeVisible();
  expect(checkout).toBe(1);
});

test('a member who pays by card can open their subscription on Stripe', async ({ page }) => {
  await signedIn(page);
  await page.route('**/api/pricing', (route) => json(route, { ...PRICING, cardPayments: true }));
  await page.route('**/api/membership', (route) => json(route, { ...NORMAL, level: 'vip', source: 'purchase', trialUsed: true, endsAt: '2027-12-20T00:00:00.000Z' }));
  await page.route('**/api/membership/portal', (route) => json(route, { url: 'https://billing.stripe.test/p/1' }));
  await page.route('https://billing.stripe.test/**', (route) => route.fulfill({ contentType: 'text/html', body: '<h1>Stripe portal</h1>' }));
  await page.goto('/membership');
  await page.getByRole('button', { name: 'Manage card subscription' }).click();
  await expect(page.getByRole('heading', { name: 'Stripe portal' })).toBeVisible();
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
  { key: 'detail', label: 'Detailed report (each category has its own price, set in Site settings)', baseCents: null },
  { key: 'deep_insights_tarot', label: 'Deep Insights: Tarot', baseCents: 999 },
  { key: 'consultation', label: 'Consultation (manual answer)', baseCents: 4900 },
];
const ADMIN_SETTINGS = {
  trialDays: 7, trialLevel: 'advanced', detailFreeDays: 30, consultationCents: 4900, plans: PLANS,
  discounts: [
    { product: 'detail', advanced: 40, vip: 100 },
    { product: 'deep_insights_tarot', advanced: 40, vip: 50 },
    { product: 'consultation', advanced: 40, vip: 50 },
  ],
};

const NUMBERS = {
  members: { advanced: 3, vip: 1 }, activeTrials: 2, trialsStarted30Days: 5, trialBuyers: 1,
  last30Days: {
    membership: { orders: 2, cents: 1798 }, detail: { orders: 1, cents: 299 },
    deepInsights: { orders: 0, cents: 0 }, consultation: { orders: 0, cents: 0 },
  },
  recentTrials: [
    { id: 'mem_1', name: 'Tia', email: 'tia@example.com', startsAt: '2026-12-20T10:00:00.000Z', endsAt: '2026-12-27T10:00:00.000Z', running: true, bought: false },
    { id: 'mem_2', name: 'Cam', email: 'cam.with.a.very.long.address.for.testing@example-long-domain.com', startsAt: '2026-12-01T10:00:00.000Z', endsAt: '2026-12-08T10:00:00.000Z', running: false, bought: true },
    { id: 'mem_3', name: 'Max', email: 'max@example.com', startsAt: '2026-11-20T10:00:00.000Z', endsAt: '2026-11-27T10:00:00.000Z', running: false, bought: false },
  ],
};

async function adminSignedIn(page: Page) {
  await page.route('**/api/admin/membership/overview', (route) => json(route, NUMBERS));
  await page.addInitScript(() => window.localStorage.setItem('tarawing_admin_session', 'preview-admin-token'));
  await page.route('**/api/admin/me', (route) => json(route, ADMIN));
}

test('an admin who does not handle orders sees how many were sold and no amounts', async ({ page }) => {
  const last30Days = Object.fromEntries(Object.entries(NUMBERS.last30Days).map(([kind, { orders }]) => [kind, { orders }]));
  await adminSignedIn(page);
  await page.route('**/api/admin/membership/overview', (route) => json(route, { ...NUMBERS, last30Days }));
  await page.route('**/api/admin/membership', (route) => json(route, { settings: ADMIN_SETTINGS, products: PRODUCTS }));
  await page.goto('/admin/membership');
  const sold = page.getByRole('table').filter({ hasText: 'Product' }).filter({ hasText: 'Orders' }).first();
  await expect(sold.getByRole('row', { name: /^Memberships/ })).toBeVisible();
  await expect(sold.getByRole('columnheader', { name: 'Amount' })).toHaveCount(0);
  await expect(sold.getByText(/\$|NaN|undefined/)).toHaveCount(0);
});

test('an admin sees who had a trial and who bought afterwards', async ({ page }) => {
  await adminSignedIn(page);
  await page.route('**/api/admin/membership', (route) => json(route, { settings: ADMIN_SETTINGS, products: PRODUCTS }));
  await page.goto('/admin/membership');
  await expect(page.getByRole('heading', { name: 'Latest trials' })).toBeVisible();
  await expect(page.getByRole('row', { name: /Tia · tia@example.com.*Running/ })).toBeVisible();
  await expect(page.getByRole('row', { name: /Cam · .*Bought/ })).toBeVisible();
  await expect(page.getByRole('row', { name: /Max · .*Ended, not bought/ })).toBeVisible();
});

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
  await expect(page.getByText('Trials running')).toBeVisible();
  await expect(page.getByRole('row', { name: /Memberships 2 \$17\.98/ })).toBeVisible();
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

test('an admin sets up Stripe: keys are sent once and never shown again', async ({ page }) => {
  let stored = { enabled: false, mode: 'test', hasSecretKey: false, secretKeyLast4: '', hasWebhookSecret: false, ready: false, webhookPath: '/api/stripe/webhook', testEmails: [] as string[] };
  const saves: unknown[] = [];
  await adminSignedIn(page);
  await page.route('**/api/admin/stripe', (route) => {
    if (route.request().method() === 'PUT') {
      const body = route.request().postDataJSON();
      saves.push(body);
      stored = {
        ...stored, enabled: body.enabled, mode: body.mode, testEmails: body.testEmails,
        hasSecretKey: stored.hasSecretKey || !!body.secretKey, secretKeyLast4: body.secretKey ? body.secretKey.slice(-4) : stored.secretKeyLast4,
        hasWebhookSecret: stored.hasWebhookSecret || !!body.webhookSecret,
        ready: body.enabled && (stored.hasSecretKey || !!body.secretKey) && (stored.hasWebhookSecret || !!body.webhookSecret),
      };
    }
    return json(route, stored);
  });
  await page.route('**/api/admin/stripe/check', (route) => json(route, { ok: true }));

  await page.goto('/admin/stripe');
  await expect(page.getByText('Status: off')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Check the saved key' })).toBeDisabled();
  await page.getByLabel('Take card payments').check();
  await page.getByLabel(/Secret key/).fill('sk_test_abcdefgh1234');
  await page.getByLabel(/Webhook signing secret/).fill('whsec_abc123');
  await expect(page.getByText('No account can pay by card in Test mode yet.')).toBeVisible();
  await page.getByLabel(/Accounts that may use test cards/).fill('me@example.test\n you@example.test, ');
  await page.getByRole('button', { name: 'Save Stripe settings' }).click();

  await expect(page.getByText('Saved.')).toBeVisible();
  await expect(page.getByText('on and ready')).toBeVisible();
  await expect(page.getByLabel(/Secret key/)).toHaveValue('');
  await expect(page.getByText('saved, ends 1234')).toBeVisible();
  const testEmails = ['me@example.test', 'you@example.test'];
  expect(saves).toEqual([{ enabled: true, mode: 'test', testEmails, secretKey: 'sk_test_abcdefgh1234', webhookSecret: 'whsec_abc123' }]);
  await page.getByRole('button', { name: 'Check the saved key' }).click();
  await expect(page.getByText('the saved key works')).toBeVisible();
  // Saving again without typing the keys keeps them: nothing secret is sent.
  await page.getByRole('button', { name: 'Save Stripe settings' }).click();
  await expect(page.getByText('Saved.')).toBeVisible();
  expect(saves[1]).toEqual({ enabled: true, mode: 'test', testEmails });
  // In Live mode every account can pay, so the list is not asked for.
  await page.getByLabel('Mode').selectOption('live');
  await expect(page.getByLabel(/Accounts that may use test cards/)).toHaveCount(0);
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

  test('the member history and the admin trial list fit the screen', async ({ page }) => {
    await signedIn(page);
    await page.route('**/api/pricing', (route) => json(route, PRICING));
    await page.route('**/api/membership', (route) => json(route, {
      ...NORMAL, level: 'vip', source: 'purchase', trialUsed: true, autoRenews: true, endsAt: '2027-01-20T10:00:00.000Z',
      periods: [
        { level: 'vip', source: 'purchase', startsAt: '2026-12-21T10:00:00.000Z', endsAt: '2027-01-20T10:00:00.000Z', current: true, cardRenewal: true },
        { level: 'advanced', source: 'trial', startsAt: '2026-12-01T10:00:00.000Z', endsAt: '2026-12-08T10:00:00.000Z', current: false, cardRenewal: false },
      ],
    }));
    await page.goto('/membership');
    await expect(page.getByRole('heading', { name: 'Your membership' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    await page.unroute('**/api/membership');
    await adminSignedIn(page);
    await page.route('**/api/admin/membership', (route) => json(route, { settings: ADMIN_SETTINGS, products: PRODUCTS }));
    await page.goto('/admin/membership');
    await expect(page.getByRole('heading', { name: 'Latest trials' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });

  test('the admin Stripe page fits the screen', async ({ page }) => {
    await adminSignedIn(page);
    await page.route('**/api/admin/stripe', (route) => json(route, { enabled: true, mode: 'live', hasSecretKey: true, secretKeyLast4: '1234', hasWebhookSecret: true, ready: true, webhookPath: '/api/stripe/webhook' }));
    await page.goto('/admin/stripe');
    await expect(page.getByRole('heading', { name: 'Stripe', exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
});
