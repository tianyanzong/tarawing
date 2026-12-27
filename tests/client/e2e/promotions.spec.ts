import { expect, test, type Page, type Route } from '@playwright/test';

const json = (route: Route, data: unknown, status = 200) => route.fulfill({
  status, contentType: 'application/json', body: JSON.stringify(status < 400 ? { data } : data),
});
const USER = { id: 'usr_p', name: 'Ann', email: 'ann@example.test', role: 'normal', createdAt: '2026-11-29T00:00:00.000Z' };
const ADMIN = { id: 'adm_p', username: 'root', role: 'super', permissions: [], isSuper: true };
const PLANS = { advanced: { monthlyCents: 999, yearlyCents: 9900 }, vip: { monthlyCents: 1999, yearlyCents: 19900 } };
const PRICING = {
  spreads: { detail: 299, deepInsights: 599 }, cardPayments: true,
  membership: { plans: PLANS, trialDays: 7, trialLevel: 'advanced', detailFreeDays: 7, discounts: [{ product: 'consultation', advanced: 10, vip: 20 }] },
};
const NORMAL = { level: 'normal', endsAt: null, source: null, trialUsed: true, trialDays: 7, trialLevel: 'advanced', plans: PLANS, periods: [], autoRenews: false, trialDaysLeft: null };
const ORDER = { id: 'ord_00000000pppp0001', amountCents: 9900, listPriceCents: 9900, promoCode: null, reference: 'TW-PPPP0001', status: 'pending' };
const offer = (code: string, name: string, priceCents: number, more = {}) => ({
  code, name, own: false, percentOff: null, amountOffCents: 9900 - priceCents, endsAt: '2027-01-05T00:00:00.000Z', priceCents, ...more,
});
const coupon = (id: string, more = {}) => ({
  id, code: 'ABCDEFGHJK', name: 'New customer', source: 'welcome', percentOff: null, amountOffCents: 500, minCents: 0, products: null,
  startsAt: '2026-12-27T00:00:00.000Z', endsAt: '2027-03-27T00:00:00.000Z', createdAt: '2026-12-27T00:00:00.000Z', state: 'running', orderId: null, usedAt: null, ...more,
});
const fits = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

async function signedIn(page: Page) {
  await page.route('**/api/**', (route) => json(route, []));
  await page.route('**/api/auth/me', (route) => json(route, USER));
  await page.route(/\/api\/readings(\?.*)?$/, (route) => json(route, { items: [], nextCursor: null }));
  await page.addInitScript(() => window.localStorage.setItem('tarawing_user_session', 'preview-user-token'));
}

/** The membership page over a stand-in that prices one order by its code. */
async function buying(page: Page) {
  const prices: Record<string, number> = { XMAS5: 9400, MYGIFT: 0 };
  let order: Omit<typeof ORDER, 'promoCode'> & { promoCode: string | null } = { ...ORDER };
  const sent: string[] = [];
  await signedIn(page);
  await page.route('**/api/pricing', (route) => json(route, PRICING));
  await page.route('**/api/membership', (route) => json(route, NORMAL));
  await page.route('**/api/payment-methods', (route) => json(route, [{ id: 'pm_1', name: 'PayID', qrImage: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=', order: 0 }]));
  await page.route('**/api/membership/orders', (route) => json(route, order, 201));
  await page.route(/\/api\/orders\/[^/]+\/(\w|-)+$/, (route) => {
    const request = route.request();
    const action = `${request.method()} ${new URL(request.url()).pathname.split('/').pop()}`;
    if (action === 'GET offers') return json(route, { order, offers: [offer('MYGIFT', 'Thank you', 0, { own: true, amountOffCents: null, percentOff: 100 }), offer('XMAS5', 'Christmas', 9400)] });
    sent.push(action);
    if (action === 'PUT code') {
      const code = String(request.postDataJSON().code).toUpperCase();
      if (!(code in prices)) return json(route, { error: 'We do not know this code. Check it and try again.', details: { code: 'PROMO_UNKNOWN' } }, 404);
      order = { ...order, amountCents: prices[code], promoCode: code };
    }
    if (action === 'DELETE code') order = { ...ORDER };
    if (action === 'POST submit-payment') {
      order = { ...ORDER };
      return json(route, { error: 'The discount code of this order can no longer be used, so its price has changed. Look at the new price first.', details: { code: 'PRICE_CHANGED' } }, 409);
    }
    return json(route, order);
  });
  await page.goto('/membership');
  await page.getByRole('button', { name: 'Buy Advanced, yearly' }).click();
  return sent;
}

test('a shown code is applied with one click, says what renews, and can be taken off', async ({ page }) => {
  await buying(page);
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('.payment-dialog__amount')).toHaveText('$99.00');
  await expect(dialog.getByText('Paid by card, it renews at $99.00 until you cancel.')).toBeVisible();
  await dialog.getByRole('button', { name: 'Apply XMAS5' }).click();
  await expect(dialog.locator('.payment-dialog__amount')).toHaveText('$94.00');
  await expect(dialog.getByText('XMAS5 takes off $5.00.')).toBeVisible();
  await expect(dialog.getByText('The code lowers the first payment only. Paid by card, it renews at $99.00 until you cancel.')).toBeVisible();
  await dialog.getByRole('button', { name: 'Remove code' }).click();
  await expect(dialog.locator('.payment-dialog__amount')).toHaveText('$99.00');
});

test('a wrong code says so, and a price that changed is shown before paying again', async ({ page }) => {
  await buying(page);
  const dialog = page.getByRole('dialog');
  const field = dialog.getByRole('textbox', { name: 'Discount code' });
  await field.fill('nonsense');
  await dialog.getByRole('button', { name: 'Use code' }).click();
  await expect(dialog.getByText('We do not know this code.')).toBeVisible();
  await expect(field).toHaveValue('nonsense');
  await field.fill('xmas5');
  await dialog.getByRole('button', { name: 'Use code' }).click();
  await expect(dialog.locator('.payment-dialog__amount')).toHaveText('$94.00');
  await expect(field).toHaveValue('');
  await dialog.getByRole('button', { name: /I have paid/ }).click();
  await expect(dialog.getByText(/its price has changed/)).toBeVisible();
  await expect(dialog.locator('.payment-dialog__amount')).toHaveText('$99.00');
});

test('an order that a coupon makes free is confirmed without paying', async ({ page }) => {
  const sent = await buying(page);
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('Your coupon: Thank you')).toBeVisible();
  await dialog.getByRole('button', { name: 'Apply MYGIFT' }).click();
  await expect(dialog.locator('.payment-dialog__amount')).toHaveText('$0.00');
  await expect(dialog.getByRole('button', { name: 'Pay by card' })).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: /I have paid/ })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Confirm order' }).click();
  await expect(dialog).toHaveCount(0);
  expect(sent).toEqual(['PUT code', 'POST confirm-free']);
});

/** Opens a page with `?promo=` and waits until the tab remembers what it should. */
async function openedLink(page: Page, address: string, kept: string) {
  await signedIn(page);
  await page.goto(address);
  await expect.poll(() => page.evaluate(
    () => JSON.parse(window.sessionStorage.getItem('tarawing_session_v1') ?? '{}').state?.drafts?.promotion?.code,
  )).toBe(kept);
}

test('the code of a link waits in the payment dialog, and is used only when asked', async ({ page }) => {
  await openedLink(page, '/faq?promo=xmas5', 'XMAS5');
  const sent = await buying(page);
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('textbox', { name: 'Discount code' })).toHaveValue('XMAS5');
  await expect(dialog.getByText('This code is from the link you opened.')).toBeVisible();
  await expect(dialog.locator('.payment-dialog__amount')).toHaveText('$99.00');
  expect(sent).toEqual([]);
  await dialog.getByRole('button', { name: 'Use code' }).click();
  await expect(dialog.locator('.payment-dialog__amount')).toHaveText('$94.00');
  await expect(dialog.getByText('This code is from the link you opened.')).toHaveCount(0);
});

test('a link with something that is no code is ignored', async ({ page }) => {
  await openedLink(page, '/faq?promo=%3Cb%3Ehello%20there%3C%2Fb%3E', '');
  await buying(page);
  await expect(page.getByRole('dialog').getByRole('textbox', { name: 'Discount code' })).toHaveValue('');
});

test('the invitation of a link is kept while looking around, and sent with the account', async ({ page }) => {
  let body: Record<string, unknown> = {};
  await page.route('**/api/auth/me', (route) => json(route, { error: 'Sign in.' }, 401));
  await page.route('**/api/auth/register', (route) => {
    body = route.request().postDataJSON();
    return json(route, { user: USER, verificationRequired: true, verificationEmailSent: true }, 201);
  });
  await page.goto('/register?invite=FRIENDCODE');
  await expect(page.getByText('A friend invited you to Tarawing.')).toBeVisible();
  await page.goto('/faq');
  await page.goto('/register');
  await expect(page.getByText('A friend invited you to Tarawing.')).toBeVisible();
  await page.getByLabel('Name').fill('Bea');
  await page.getByLabel('Email').fill('bea@example.test');
  await page.getByLabel(/Password/).fill('quiet-harbour-42');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText(/Account created/)).toBeVisible();
  expect(body.invite).toBe('FRIENDCODE');
  await expect(page.getByText('A friend invited you to Tarawing.')).toHaveCount(0);
});

const INVITE = {
  enabled: true, code: 'FRIENDCODE', rewardCents: 500, waitDays: 7, yearlyLimit: 100, joined: 1, rewarded: 0,
  friends: [{ joinedAt: '2026-12-27T00:00:00.000Z', status: 'waiting', decidedAt: null }],
};
async function couponsTab(page: Page) {
  await signedIn(page);
  let coupons = [coupon('prm_1'), coupon('prm_2', { name: 'Old', state: 'ended' })];
  await page.route('**/api/coupons', (route) => {
    if (route.request().method() === 'GET') return json(route, { coupons, invite: INVITE });
    coupons = [coupon('prm_3', { name: 'Partner', code: 'PARTNER123', amountOffCents: null, percentOff: 20 }), ...coupons];
    return json(route, coupons);
  });
  await page.goto('/dashboard?tab=coupons');
}

test('the dashboard shows coupons and the invitation, and takes a code', async ({ page }) => {
  await couponsTab(page);
  await expect(page.getByRole('row', { name: /New customer.*\$5\.00 off.*Can be used/ })).toBeVisible();
  await expect(page.getByRole('row', { name: /Old.*Ended/ })).toBeVisible();
  await expect(page.getByLabel('Your invitation link')).toHaveValue(/\/register\?invite=FRIENDCODE$/);
  await expect(page.getByText(/7 days after their first payment.*up to 100 coupons/)).toBeVisible();
  await expect(page.getByText(/A friend joined .* No reward yet/)).toBeVisible();
  await page.getByRole('textbox', { name: 'Add a code you were given' }).fill('partner123');
  await page.getByRole('button', { name: 'Add code' }).click();
  await expect(page.getByRole('row', { name: /Partner.*20% off/ })).toBeVisible();
});

const promotion = (id: string, more = {}) => ({
  id, code: 'XMAS5', kind: 'site', name: 'Christmas', channel: 'Instagram', percentOff: null, amountOffCents: 500, minCents: 0, products: null,
  maxUses: null, oncePerUser: true, showAtCheckout: true, startsAt: '2026-12-20T00:00:00.000Z', endsAt: '2027-01-05T00:00:00.000Z',
  status: 'active', state: 'running', createdAt: '2026-12-20T00:00:00.000Z', codes: 1, uses: 3, ...more,
});
const TERMS = { enabled: true, amountOffCents: 500, minCents: 0, validMonths: 3 };

async function promotionsPage(page: Page, revenue = true) {
  let list = [promotion('prm_a')];
  const sent: { what: string; body: Record<string, unknown> }[] = [];
  const row = {
    channel: 'Instagram', paidOrders: 3, freeOrders: 0, refundedOrders: 1, ...(revenue ? { receivedCents: 7200, discountCents: 1500, refundedCents: 2400 } : {}),
  };
  await page.addInitScript(() => window.localStorage.setItem('tarawing_admin_session', 'preview'));
  await page.route('**/api/admin/me', (route) => json(route, ADMIN));
  await page.route('**/api/admin/promotion-results**', (route) => json(route, {
    revenue, channels: [row], promotions: [{ ...row, id: 'prm_a', source: 'admin', name: 'Christmas' }],
  }));
  await page.route(/\/api\/admin\/promotions(\/.*)?$/, (route) => {
    const request = route.request();
    if (request.url().endsWith('/codes')) return json(route, [{ code: 'AAAA2222', claimed: false, used: false }, { code: 'BBBB3333', claimed: true, used: true }]);
    if (request.method() === 'GET') return json(route, { promotions: list, settings: { welcome: TERMS, referral: { ...TERMS, yearlyLimit: 100 } } });
    const body = request.postDataJSON();
    sent.push({ what: request.method(), body });
    if (request.method() === 'PUT') { list = list.map((p) => ({ ...p, ...body, state: body.status === 'active' ? 'running' : body.status })); return json(route, list[0]); }
    const made = promotion('prm_b', { name: body.name, kind: body.kind, codes: body.count ?? 1, uses: 0, channel: null });
    list = [made, ...list];
    return json(route, made, 201);
  });
  await page.goto('/admin/promotions');
  return sent;
}

test('an admin creates codes, pauses one, and sees what each channel brought', async ({ page }) => {
  const sent = await promotionsPage(page);
  await expect(page.getByRole('navigation', { name: 'Products' }).getByRole('link', { name: 'Membership' })).toHaveAttribute('href', '/admin/membership');
  await expect(page.getByRole('row', { name: /Instagram.*3.*\$72\.00.*\$15\.00.*1 \(\$24\.00\)/ })).toBeVisible();

  await page.getByLabel('Name (customers see it)').fill('Partners');
  await page.getByLabel('Who can use it').selectOption('single');
  await page.getByLabel(/How many codes/).fill('2');
  await page.getByLabel('Takes off').selectOption('percent');
  await page.getByLabel(/Percent off/).fill('50');
  await page.getByRole('button', { name: 'Create promotion' }).click();
  await expect(page.getByText(/2 codes were made/)).toBeVisible();
  // No end is sent: the server makes it three months.
  expect(sent[0]).toEqual({ what: 'POST', body: { name: 'Partners', percentOff: 50, minCents: 0, products: [], kind: 'single', channel: '', count: 2 } });
  await page.getByRole('button', { name: 'Codes', exact: true }).click();
  await expect(page.getByLabel('1 of 2 still free')).toHaveValue(/AAAA2222 {2}free\nBBBB3333 {2}used/);

  const christmas = page.getByRole('row', { name: /XMAS5.*Can be used/ });
  await christmas.getByRole('button', { name: 'Pause' }).click();
  await expect(page.getByRole('row', { name: /XMAS5.*Paused/ })).toBeVisible();
  expect(sent[1]).toEqual({ what: 'PUT', body: { status: 'paused' } });
});

test('an admin copies the link of a code, and the links of codes that are still free', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await promotionsPage(page);
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
  const origin = new URL(page.url()).origin;
  const christmas = page.getByRole('row', { name: /XMAS5/ });
  await christmas.getByRole('button', { name: 'Copy link' }).click();
  await expect(christmas.getByRole('button', { name: 'Copied' })).toBeVisible();
  expect(await clipboard()).toBe(`${origin}/?promo=XMAS5`);

  await page.getByLabel('Name (customers see it)').fill('Partners');
  await page.getByLabel('Who can use it').selectOption('single');
  await page.getByLabel(/How many codes/).fill('2');
  await page.getByRole('button', { name: 'Create promotion' }).click();
  await page.getByRole('button', { name: 'Codes', exact: true }).click();
  const links = page.getByRole('button', { name: 'Copy links of free codes' });
  await links.click();
  await expect(links).toHaveCount(0);
  expect(await clipboard()).toBe(`${origin}/?promo=AAAA2222`);
});

test('an admin without revenue sees the counts and no amounts', async ({ page }) => {
  await promotionsPage(page, false);
  await expect(page.getByRole('columnheader', { name: 'Paid orders' }).first()).toBeVisible();
  await expect(page.getByRole('columnheader', { name: 'Received' })).toHaveCount(0);
});

test('an admin gives and cancels the coupon of a customer', async ({ page }) => {
  let coupons = [coupon('prm_1')];
  await page.addInitScript(() => window.localStorage.setItem('tarawing_admin_session', 'preview'));
  await page.route('**/api/admin/me', (route) => json(route, ADMIN));
  await page.route('**/api/admin/users?**', (route) => json(route, {
    items: [{ ...USER, lastActive: null, membershipLevel: 'normal', membershipEndsAt: null }], nextCursor: null,
  }));
  await page.route('**/api/admin/users/usr_p/coupons**', (route) => {
    const method = route.request().method();
    if (method === 'POST') coupons = [coupon('prm_9', { name: route.request().postDataJSON().name }), ...coupons];
    if (method === 'DELETE') coupons = coupons.map((c) => (c.id === 'prm_9' ? { ...c, state: 'ended' } : c));
    return json(route, { coupons, invitedBy: { id: 'usr_i', name: 'Ina', email: 'ina@example.test' }, invited: { joined: 2, rewarded: 1 } });
  });
  await page.route('**/api/admin/users/usr_p/coupons/prm_9', (route) => {
    coupons = coupons.map((c) => (c.id === 'prm_9' ? { ...c, state: 'ended' } : c));
    return json(route, { coupons, invitedBy: null, invited: { joined: 2, rewarded: 1 } });
  });
  page.on('dialog', (dialog) => { void dialog.accept(); });
  await page.goto('/admin/users');
  await page.getByRole('button', { name: 'Coupons' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('Invited by ina@example.test. Friends invited: 2, rewarded: 1.')).toBeVisible();
  await dialog.getByLabel('Name (customers see it)').fill('Loyal friend');
  await dialog.getByRole('button', { name: 'Give coupon' }).click();
  const row = dialog.getByRole('row', { name: /Loyal friend/ });
  await row.getByRole('button', { name: 'Cancel coupon' }).click();
  await expect(row.getByText('Ended')).toBeVisible();
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 375, height: 740 } });

  test('the payment dialog, the coupons and the promotions page fit', async ({ page }) => {
    await buying(page);
    await page.getByRole('button', { name: 'Apply XMAS5' }).click();
    await expect(page.getByText('XMAS5 takes off $5.00.')).toBeVisible();
    expect(await fits(page)).toBe(true);
    const box = page.getByRole('region', { name: 'Discount code' });
    expect(await box.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
    await couponsTab(page);
    await expect(page.getByRole('heading', { name: 'Invite a friend' })).toBeVisible();
    expect(await fits(page)).toBe(true);
    await promotionsPage(page);
    await expect(page.getByRole('heading', { name: 'Results' })).toBeVisible();
    expect(await fits(page)).toBe(true);
  });
});
