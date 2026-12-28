import { expect, test, type Page, type Route } from '@playwright/test';

const USER = { id: 'usr_o', name: 'Ann', email: 'ann@example.test', role: 'normal', createdAt: '2026-11-29T00:00:00.000Z' };
const json = (route: Route, data: unknown, status = 200) => route.fulfill({
  status, contentType: 'application/json', body: JSON.stringify(status < 400 ? { data } : data),
});
type Asked = { status: string; reason: string | null; reply: string | null; hintStatus: string; createdAt: string; decidedAt: string | null };
interface Row { id: string; productCode: string; amountCents: number; currency: string; status: string; paidAt: string | null; createdAt: string; refundRequest: Asked | null }
const order = (id: string, more: Partial<Row> = {}): Row => ({
  id: `ord_000000000000${id}`, productCode: 'membership_vip_monthly', amountCents: 1499, currency: 'USD', status: 'paid',
  paidAt: '2026-12-24T01:00:00.000Z', createdAt: '2026-12-24T00:00:00.000Z', refundRequest: null, ...more,
});
const asked = (more: Partial<Asked> = {}): Asked => ({
  status: 'open', reason: null, reply: null, hintStatus: 'yes', createdAt: '2026-12-25T01:00:00.000Z', decidedAt: null, ...more,
});

/** The dashboard's Orders tab over a small stand-in that remembers requests. */
async function open(page: Page, rows: Row[], hint = { status: 'yes', reason: 'Within 7 days and nothing used yet.' }, support: string | null = null) {
  const sent: { what: string; body: unknown }[] = [];
  await page.route('**/api/**', (route) => json(route, []));
  await page.route('**/api/auth/me', (route) => json(route, USER));
  await page.route(/\/api\/readings(\?.*)?$/, (route) => json(route, { items: [], nextCursor: null }));
  await page.route(/\/api\/orders/, (route) => {
    const request = route.request();
    const [, id, action] = /^\/api\/orders(?:\/([^/]+))?(?:\/(.+))?$/.exec(new URL(request.url()).pathname)!;
    const row = rows.find((r) => r.id === id);
    if (!id) return json(route, { items: rows, nextCursor: null });
    if (!action) return json(route, { ...row, refundHint: hint });
    sent.push({ what: request.method(), body: request.postDataJSON() });
    row!.refundRequest = request.method() === 'POST' ? asked() : null;
    return json(route, request.method() === 'POST' ? { request: row!.refundRequest, support } : { withdrawn: true }, request.method() === 'POST' ? 201 : 200);
  });
  await page.addInitScript(() => window.localStorage.setItem('tarawing_user_session', 'preview-user-token'));
  await page.goto('/dashboard');
  await page.getByRole('button', { name: 'Orders', exact: true }).click();
  return sent;
}
const rowOf = (page: Page, reference: string) => page.getByRole('row', { name: new RegExp(reference) });

test('a paid order can be asked back and the request withdrawn', async ({ page }) => {
  const sent = await open(page, [order('dddd0001')]);
  const row = rowOf(page, 'TW-DDDD0001');
  await expect(row.getByText('VIP membership · monthly')).toBeVisible();
  await expect(row.getByText('$14.99')).toBeVisible();

  await row.getByRole('button', { name: 'Ask for a refund' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText(/fits our refund rule/)).toBeVisible();
  await dialog.getByLabel(/Reason/).fill('  Bought by mistake ');
  await dialog.getByRole('button', { name: 'Send request' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(row.getByText(/Refund requested/)).toBeVisible();
  await expect(row.getByRole('button', { name: 'Ask for a refund' })).toHaveCount(0);

  await row.getByRole('button', { name: 'Withdraw request' }).click();
  await expect(row.getByRole('button', { name: 'Ask for a refund' })).toBeVisible();
  expect(sent).toEqual([{ what: 'POST', body: { reason: 'Bought by mistake' } }, { what: 'DELETE', body: null }]);
});

test('an order that was not delivered fits the rule after 7 days, and the dialog says why', async ({ page }) => {
  await open(page, [order('dddd0010', { productCode: 'deep_insights_tarot' })], { status: 'yes', reason: 'Paid more than 7 days ago, but not delivered yet.' });
  await page.getByRole('button', { name: 'Ask for a refund' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText(/fits our refund rule/)).toBeVisible();
  await expect(dialog.getByText(/not delivered yet/)).toBeVisible();
  await expect(dialog.getByText(/within the last 7 days/)).toHaveCount(0);
});

test('an order that needs a look says why', async ({ page }) => {
  await open(page, [order('dddd0011', { productCode: 'deep_insights_tarot' })], { status: 'check', reason: 'The answer to its follow-up question is late.' });
  await page.getByRole('button', { name: 'Ask for a refund' }).click();
  await expect(page.getByRole('dialog').getByText(/follow-up question is late/)).toBeVisible();
});

test('an order outside the rule says so and can still be asked about', async ({ page }) => {
  const sent = await open(page, [order('dddd0002')], { status: 'no', reason: 'Paid more than 7 days ago.' });
  await page.getByRole('button', { name: 'Ask for a refund' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText(/Paid more than 7 days ago\./)).toBeVisible();
  await expect(dialog.getByText(/not delivered/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Send request' }).click();
  await expect(dialog).toHaveCount(0);
  expect(sent).toEqual([{ what: 'POST', body: {} }]);
});

test('only paid orders that cost something offer it, and an answer is shown', async ({ page }) => {
  await open(page, [
    order('dddd0003', { status: 'membership_tobepaid', paidAt: null }), order('dddd0004', { amountCents: 0 }),
    order('dddd0005', { status: 'refunded', refundRequest: asked({ status: 'approved' }) }),
    order('dddd0006', { refundRequest: asked({ status: 'declined', reply: 'It was already used.' }) }),
  ]);
  await expect(rowOf(page, 'TW-DDDD0003').getByText('Payment being checked')).toBeVisible();
  await expect(rowOf(page, 'TW-DDDD0005').getByText('Refunded', { exact: true })).toBeVisible();
  const declined = rowOf(page, 'TW-DDDD0006');
  await expect(declined.getByText(/It was already used\./)).toBeVisible();
  await expect(declined.getByRole('link', { name: /contact support/i })).toHaveAttribute('href', '/faq');
  await expect(page.getByRole('button', { name: 'Ask for a refund' })).toHaveCount(0);
});

test('help is shown when the reason calls for it', async ({ page }) => {
  await open(page, [order('dddd0007')], undefined, 'Please talk to someone now.');
  await page.getByRole('button', { name: 'Ask for a refund' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Send request' }).click();
  await expect(dialog.getByText('Please talk to someone now.')).toBeVisible();
  await expect(dialog.getByText(/received your request/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(rowOf(page, 'TW-DDDD0007').getByText(/Refund requested/)).toBeVisible();
});

test('a customer without orders is told so', async ({ page }) => {
  await open(page, []);
  await expect(page.getByText('No orders yet.')).toBeVisible();
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 375, height: 812 } });
  test('the orders and the dialog fit the screen', async ({ page }) => {
    await open(page, [order('dddd0008'), order('dddd0009', { refundRequest: asked({ status: 'declined', reply: 'A long answer '.repeat(12) }) })]);
    const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    const button = page.getByRole('button', { name: 'Ask for a refund' });
    await button.scrollIntoViewIfNeeded();
    await expect(button).toBeInViewport();
    expect(await fits()).toBe(true);
    await button.click();
    await expect(page.getByRole('dialog').getByRole('button', { name: 'Send request' })).toBeInViewport();
    expect(await fits()).toBe(true);
  });
});

test('the privacy page says what a refund request keeps and for how long', async ({ page }) => {
  await page.goto('/privacy');
  const section = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Refund requests' }) });
  await expect(section).toContainText('the reason you write');
  await expect(section).toContainText('two years after');
  await expect(section).toContainText('delete your account');
});

test('the privacy page says who handles a card payment and what is kept of it', async ({ page }) => {
  await page.goto('/privacy');
  const section = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Payments' }) });
  await expect(section).toContainText('Stripe');
  await expect(section).toContainText('never see or store your card number');
  await expect(section).toContainText('your email address');
  await expect(section).toContainText('delete your account');
});
