import { expect, test, type Page, type Route } from '@playwright/test';

const json = (route: Route, data: unknown) => route.fulfill({
  status: 200, contentType: 'application/json', body: JSON.stringify({ data }),
});
const ADMIN = { id: 'adm_o', username: 'orders', role: 'admin', permissions: ['orders'], isSuper: false };
const order = (id: string, more: object) => ({
  id: `ord_000000000000${id}`, userId: 'usr_1', userEmail: 'ann@example.test', readingId: null, productCode: 'consultation',
  amountCents: 4900, currency: 'USD', channel: 'qr:1', status: 'paid', paidAt: '2026-12-24T01:00:00.000Z',
  createdAt: '2026-12-24T00:00:00.000Z', refundRequest: null, ...more,
});

async function open(page: Page, items: object[]) {
  const done: { what: string; body: unknown }[] = [];
  const asked: string[] = [];
  await page.addInitScript(() => window.localStorage.setItem('tarawing_admin_session', 'preview'));
  await page.route('**/api/admin/me', (route) => json(route, ADMIN));
  await page.route(/\/api\/admin\/orders/, (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === 'GET') { asked.push(url.search); return json(route, { nextCursor: null, items }); }
    done.push({ what: url.pathname, body: request.postDataJSON() });
    return json(route, {});
  });
  await page.goto('/admin/orders');
  return { done, asked };
}

test('every kind of submitted payment can be verified or rejected', async ({ page }) => {
  const waiting = [
    ['aaaa0001', 'detail_tobepaid', 'detail_tarot'], ['aaaa0002', 'deep_insights_tobepaid', 'deep_insights_tarot'],
    ['aaaa0003', 'membership_tobepaid', 'membership_vip_monthly'], ['aaaa0004', 'consultation_tobepaid', 'consultation'],
  ];
  const { done } = await open(page, waiting.map(([id, status, productCode]) => order(id, { status, productCode, paidAt: null })));
  await expect(page.getByRole('button', { name: 'Verify payment' })).toHaveCount(4);
  await expect(page.getByRole('button', { name: 'Reject payment' })).toHaveCount(4);
  await expect(page.getByRole('button', { name: 'Remove', exact: true })).toHaveCount(0);
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('row', { name: /VIP membership/ }).getByRole('button', { name: 'Verify payment' }).click();
  await expect.poll(() => done.map((d) => d.what)).toEqual(['/api/admin/orders/ord_000000000000aaaa0003/verify-payment']);
});

test('the refund question says whether money moves', async ({ page }) => {
  await open(page, [order('bbbb0001', { channel: 'stripe' }), order('bbbb0002', {})]);
  const question = async (reference: string) => {
    let text = '';
    page.once('dialog', (dialog) => { text = dialog.message(); return dialog.dismiss(); });
    await page.getByRole('row', { name: new RegExp(reference) }).getByRole('button', { name: 'Refund', exact: true }).click();
    return text;
  };
  const card = await question('TW-BBBB0001');
  expect(card).toContain('$49.00');
  expect(card).toMatch(/goes back to the customer's card/);
  expect(await question('TW-BBBB0002')).toMatch(/return the payment to the customer yourself/);
});

test('a refund request shows its reason and can be declined with an answer', async ({ page }) => {
  const { done, asked } = await open(page, [order('cccc0001', {
    refundHint: { status: 'no', reason: 'Paid more than 7 days ago.' },
    refundRequest: {
      status: 'open', reason: 'Bought it twice', reply: null, hintStatus: 'yes', hintReason: 'Within 7 days and nothing used yet.',
      createdAt: '2026-12-25T01:00:00.000Z', decidedAt: null,
    },
  })]);
  const row = page.getByRole('row', { name: /TW-CCCC0001/ });
  await expect(row.getByText('Refund requested')).toBeVisible();
  await expect(row.getByText('Bought it twice')).toBeVisible();
  await expect(row.getByText('Fits refund rule')).toBeVisible();
  await expect(row.getByText('Outside refund rule')).toHaveCount(0);
  await expect(row.getByRole('button', { name: 'Remove', exact: true })).toHaveCount(0);

  page.once('dialog', (dialog) => dialog.accept('   '));
  await row.getByRole('button', { name: 'Decline refund' }).click();
  await expect(page.getByText('Write a reason: the customer sees it.')).toBeVisible();
  expect(done).toEqual([]);

  page.once('dialog', (dialog) => dialog.accept('Both were used.'));
  await row.getByRole('button', { name: 'Decline refund' }).click();
  await expect.poll(() => done).toEqual([{ what: '/api/admin/orders/ord_000000000000cccc0001/decline-refund', body: { reason: 'Both were used.' } }]);

  await page.getByLabel('Status', { exact: true }).selectOption('refund_requested');
  await expect.poll(() => asked.at(-1)).toContain('status=refund_requested');
});

test('the overview leads to the waiting requests', async ({ page }) => {
  await open(page, []);
  await page.route('**/api/admin/stats', (route) => json(route, {
    totalUsers: 0, totalReadings: 0, paidOrders: 0, revenueCents: 0, readingsByType: [],
    waiting: {
      awaitingVerification: 0, oldestSubmittedAt: null, awaitingReport: 0, draftsToReview: 0,
      refundRequests: 3, oldestRefundRequestAt: '2026-12-25T01:00:00.000Z',
    },
  }));
  await page.goto('/admin');
  const card = page.getByRole('link', { name: /Refund requests/ });
  await expect(card).toContainText('3');
  await card.click();
  await expect(page.getByLabel('Status', { exact: true })).toHaveValue('refund_requested');
});

test('a payment made with a test card is marked', async ({ page }) => {
  await open(page, [order('dddd0001', { channel: 'stripe', testPayment: true }), order('dddd0002', { channel: 'stripe', testPayment: false })]);
  await expect(page.getByRole('row', { name: /TW-DDDD0001/ })).toContainText('Test card, no real money');
  await expect(page.getByRole('row', { name: /TW-DDDD0002/ })).not.toContainText('Test card');
});
