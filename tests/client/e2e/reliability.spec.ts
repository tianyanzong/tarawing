import { expect, test, type Page, type Route } from '@playwright/test';

const json = (route: Route, status: number, body: unknown) => route.fulfill({
  status, contentType: 'application/json', body: JSON.stringify(body),
});
const card = (name: string) => ({ cards: [{ position: 'Draw', card: { name, meaning: 'M.', reversed: false, arcana: 'major', num: 0 } }] });

/** Answers each draw in turn with one of `answers`, and records what was sent. */
async function draws(page: Page, answers: Array<(route: Route) => Promise<void>>) {
  const sent: Array<Record<string, string>> = [];
  await page.route('**/api/readings', (route) => {
    sent.push(route.request().postDataJSON());
    return answers[sent.length - 1](route);
  });
  await page.route('**/api/readings/rd_*', (route) => json(route, 503, { error: 'Not needed here.' }));
  return sent;
}
const drawn = (id: string, name: string) => (route: Route) => json(route, 201, { data: { id, resultBasic: card(name) } });

test('a draw that fails keeps the last cards, and trying again asks for the same draw', async ({ page }) => {
  const sent = await draws(page, [
    drawn('rd_1', 'The Fool'), (route) => route.abort(), (route) => json(route, 502, {}), drawn('rd_2', 'The Sun'), drawn('rd_3', 'The Moon'),
  ]);
  await page.goto('/tarot');
  const draw = page.getByRole('button', { name: 'Draw', exact: true });
  await draw.click();
  await expect(page.locator('.tarot-card')).toContainText('The Fool');

  await draw.click();
  await expect(page.getByText(/server could not be reached/i)).toBeVisible();
  await expect(page.locator('.tarot-card')).toContainText('The Fool');

  await draw.click();
  await expect.poll(() => sent.length).toBe(3);
  await expect(page.locator('.tarot-card')).toContainText('The Fool');
  await draw.click();
  await expect(page.locator('.tarot-card')).toContainText('The Sun');
  expect(sent[2].requestId).toBe(sent[1].requestId);
  expect(sent[3].requestId).toBe(sent[1].requestId);
  expect(sent[1].requestId).not.toBe(sent[0].requestId);

  await draw.click();
  await expect(page.locator('.tarot-card')).toContainText('The Moon');
  expect(sent[4].requestId).not.toBe(sent[3].requestId);
});

test('a draw whose answer was lost is asked for again after a reload', async ({ page }) => {
  const sent = await draws(page, [(route) => route.abort(), drawn('rd_1', 'The Sun'), drawn('rd_2', 'The Moon')]);
  await page.goto('/tarot');
  const draw = page.getByRole('button', { name: 'Draw', exact: true });
  await draw.click();
  await expect(page.getByText(/server could not be reached/i)).toBeVisible();
  await page.reload();
  await draw.click();
  await expect(page.locator('.tarot-card')).toContainText('The Sun');
  expect(sent[1].requestId).toBe(sent[0].requestId);

  await page.reload();
  await draw.click();
  await expect(page.locator('.tarot-card')).toContainText('The Moon');
  expect(sent[2].requestId).not.toBe(sent[1].requestId);
});

test('a draw made without a connection is sent by itself once there is one', async ({ page, context }) => {
  await page.goto('/tarot');
  const draw = page.getByRole('button', { name: 'Draw', exact: true });
  await expect(draw).toBeEnabled();
  await page.waitForLoadState('networkidle');
  await context.setOffline(true);
  await draw.click();
  await expect(page.getByText('You are offline. This will be sent by itself once you are connected again.')).toBeVisible();

  const sent = await draws(page, [drawn('rd_1', 'The Sun')]);
  await context.setOffline(false);
  await expect(page.locator('.tarot-card')).toContainText('The Sun');
  await expect(page.getByText(/you are offline/i)).toHaveCount(0);
  expect(sent).toHaveLength(1);
});

test('a draw cut off on the way is sent again under its number, but not once the question has changed', async ({ page }) => {
  const sent = await draws(page, [(route) => route.abort(), (route) => route.abort(), drawn('rd_1', 'The Sun')]);
  const cameBack = () => page.evaluate(() => { window.dispatchEvent(new Event('online')); });
  await page.goto('/tarot');
  const draw = page.getByRole('button', { name: 'Draw', exact: true });
  await draw.click();
  const unreachable = page.getByText(/server could not be reached/i);
  await expect(unreachable).toBeVisible();
  await cameBack();
  await expect.poll(() => sent.length).toBe(2);
  expect(sent[1]).toEqual(sent[0]);
  await expect(unreachable).toBeVisible();

  await page.locator('#tarot-question').fill('Something else');
  await cameBack();
  await draw.click();
  await expect(page.locator('.tarot-card')).toContainText('The Sun');
  expect(sent).toHaveLength(3);
  expect(sent[2].question).toBe('Something else');
  expect(sent[2].requestId).not.toBe(sent[1].requestId);
});

test('an AI draft is waited for, and a failure is shown', async ({ page }) => {
  const reading = {
    id: 'rd_ai', userId: 'u', userEmail: 'a@example.test', type: 'tarot', question: null, status: 'detail_unpaid',
    createdAt: '2026-12-01T00:00:00.000Z', resultBasic: {}, simpleReport: null, detailedReport: null,
    deepInsightsReport: null, deepInsightsDraft: null, aiPrompt: 'Prompt', adminNotes: null,
  };
  await page.addInitScript(() => localStorage.setItem('tarawing_admin_session', 'preview'));
  await page.route('**/api/admin/me', (route) => json(route, 200, { data: { id: 'adm', username: 'a', role: 'super', permissions: [], isSuper: true } }));
  await page.route(/\/api\/admin\/readings(?:\?.*)?$/, (route) => json(route, 200, { data: { items: [reading], nextCursor: null } }));
  await page.route('**/api/admin/readings/rd_ai', (route) => json(route, 200, { data: reading }));
  let started = 0;
  await page.route('**/deep-insights/generate-ai', (route) => { started += 1; return json(route, 202, { data: { id: `job_${started}`, status: 'queued' } }); });
  let asked = 0;
  await page.route('**/generation/job_1', (route) => {
    asked += 1;
    if (asked === 1) return json(route, 200, { data: { status: 'running', error: null } });
    return json(route, 200, { data: { status: 'done', error: null, deepInsightsDraft: 'Written by the machine.', deepInsightsDraftDoc: null } });
  });
  await page.route('**/generation/job_2', (route) => json(route, 200, { data: { status: 'failed', error: 'All enabled AI providers failed.' } }));
  page.on('dialog', (dialog) => dialog.accept());

  await page.goto('/admin/readings?id=rd_ai');
  const write = page.getByRole('button', { name: 'Draft with AI' });
  await write.click();
  await expect(page.getByText(/You can leave this page/)).toBeVisible();
  await expect(page.getByText('Draft written. Read it before publishing.')).toBeVisible({ timeout: 15000 });
  await expect(page.getByLabel('Section 1 text')).toHaveValue('Written by the machine.');

  await write.click();
  await expect(page.getByText('All enabled AI providers failed.')).toBeVisible({ timeout: 15000 });
  await expect(page.getByLabel('Section 1 text')).toHaveValue('Written by the machine.');
});
