import { expect, test, type Page, type Route } from '@playwright/test';

const USER = { id: 'usr_c', name: 'Reader', email: 'reader@tarawing.app', role: 'normal', createdAt: '2026-12-01T00:00:00.000Z' };

const json = (route: Route, data: unknown, status = 200) => route.fulfill({
  status, contentType: 'application/json', body: JSON.stringify(status < 400 ? { data } : data),
});

async function signedIn(page: Page) {
  await page.addInitScript(() => window.localStorage.setItem('tarawing_user_session', 'preview-user-token'));
  await page.route('**/api/auth/me', (route) => json(route, USER));
}

const openConsultations = (page: Page, open: boolean) =>
  page.route('**/api/settings', (route) => json(route, { consultationsEnabled: open }));

test('consultations are not offered while closed', async ({ page }) => {
  await openConsultations(page, false);
  await page.goto('/consult');

  await expect(page.getByText('Consultations are not open at the moment.')).toBeVisible();
  await expect(page.getByRole('navigation').getByRole('link', { name: 'Consult' })).toHaveCount(0);
});

test('a customer asks a question and reads the reply', async ({ page }) => {
  const rows: Array<Record<string, unknown>> = [{
    id: 'cns_1', question: 'An earlier question?', adminReply: 'An earlier answer.', status: 'answered',
    createdAt: '2026-12-01T00:00:00.000Z',
  }];
  await signedIn(page);
  await openConsultations(page, true);
  await page.route('**/api/consultations', (route) => {
    if (route.request().method() !== 'POST') return json(route, rows);
    rows.unshift({ id: 'cns_2', question: route.request().postDataJSON().question, adminReply: null, status: 'open', createdAt: '2026-12-02T00:00:00.000Z' });
    return json(route, { id: 'cns_2', orderId: 'ord_free', amountCents: 0, status: 'open' }, 201);
  });

  await page.goto('/consult');
  await expect(page.getByRole('navigation').getByRole('link', { name: 'Consult' })).toBeVisible();
  await expect(page.getByText('An earlier answer.')).toBeVisible();
  await page.getByLabel('Your question').fill('Should I move?');
  await page.getByRole('button', { name: 'Send question' }).click();

  await expect(page.getByText('Your question has been sent.')).toBeVisible();
  await expect(page.getByText('Should I move?')).toBeVisible();
  await expect(page.getByLabel('Your question')).toHaveValue('');
});

test('a question that asks for help shows where to find it', async ({ page }) => {
  await signedIn(page);
  await openConsultations(page, true);
  await page.route('**/api/consultations', (route) => (route.request().method() === 'POST'
    ? json(route, { error: 'Please talk to someone now.', details: { code: 'SUPPORT' } }, 422)
    : json(route, [])));

  await page.goto('/consult');
  await page.getByLabel('Your question').fill('Something heavy');
  await page.getByRole('button', { name: 'Send question' }).click();

  await expect(page.getByRole('alert').filter({ hasText: 'Please talk to someone now.' })).toBeVisible();
});

test('the owner shares a reading, then stops', async ({ page }) => {
  await signedIn(page);
  await page.route('**/api/readings/rd_s', (route) => json(route, {
    id: 'rd_s', type: 'holy_triangle', category: 'spreads', question: 'Private?', status: 'new',
    createdAt: '2026-12-01T00:00:00.000Z', owned: true, mine: true, shareKey: null,
    resultBasic: { deck: 'tarot', cards: [] }, simpleReport: 'Simple.', detailedUnlocked: false,
    detailedReport: null, pricing: { deepInsightsCents: 599 },
    deepInsights: { ordered: false, paid: false, ready: false, pending: false, submitted: false },
  }));
  const calls: string[] = [];
  await page.route('**/api/readings/rd_s/share', (route) => {
    calls.push(route.request().method());
    return json(route, route.request().method() === 'POST' ? { shareKey: 'shr_abc' } : { ok: true });
  });

  await page.goto('/readings/rd_s');
  await page.getByRole('button', { name: 'Share this reading' }).click();
  await expect(page.getByLabel('Share link')).toHaveValue(/\/share\/shr_abc$/);
  await page.getByRole('button', { name: 'Stop sharing' }).click();

  await expect(page.getByRole('button', { name: 'Share this reading' })).toBeVisible();
  expect(calls).toEqual(['POST', 'DELETE']);
});

test('a share link shows the summary and is kept out of search', async ({ page }) => {
  await page.route('**/api/share/shr_abc', (route) => json(route, {
    type: 'holy_triangle', createdAt: '2026-12-01T00:00:00.000Z', resultBasic: { deck: 'tarot', cards: [] },
    simpleReport: 'A short summary.',
  }));
  await page.route('**/api/share/shr_gone', (route) => json(route, { error: 'Shared reading not found.' }, 404));

  await page.goto('/share/shr_abc');
  await expect(page.getByText('A short summary.')).toBeVisible();
  // Charts carry a "Jump to your written report" link to this anchor.
  await expect(page.locator('#report')).toContainText('A short summary.');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);

  await page.goto('/share/shr_gone');
  await expect(page.getByText('This link is no longer shared.')).toBeVisible();
});
