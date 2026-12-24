import { expect, test, type Page, type Route } from '@playwright/test';

const USER = { id: 'usr_daily', name: 'Reader', email: 'reader@tarawing.app', role: 'normal', createdAt: '2026-11-29T00:00:00.000Z' };
const json = (route: Route, status: number, body: unknown) => route.fulfill({
  status, contentType: 'application/json', body: JSON.stringify(body),
});

const CARD = {
  id: 'rd_day', date: '2026-12-17', topic: 'career',
  card: { name: 'The Star', reversed: false },
  message: 'After a hard stretch, work that matters to you is worth moving toward.',
};

async function signedIn(page: Page) {
  await page.route('**/api/**', (route) => json(route, 200, { data: [] }));
  await page.route('**/api/auth/me', (route) => json(route, 200, { data: USER }));
  await page.route('**/api/readings', (route) => json(route, 200, { data: { items: [], nextCursor: null } }));
  await page.addInitScript(() => window.localStorage.setItem('tarawing_user_session', 'preview-user-token'));
}

test('today’s card is drawn once, for the chosen topic', async ({ page }) => {
  await signedIn(page);
  const sent: Array<{ date: string; topic?: string }> = [];
  await page.route('**/api/daily-card**', (route) => {
    if (route.request().method() === 'GET') return json(route, 200, { data: null });
    sent.push(route.request().postDataJSON());
    return json(route, 200, { data: CARD });
  });
  await page.goto('/dashboard');
  await page.getByLabel('About').selectOption('career');
  await page.getByRole('button', { name: 'Draw today’s card' }).click();

  await expect(page.getByText(CARD.message)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open this reading' })).toHaveAttribute('href', '/readings/rd_day');
  await expect(page.getByRole('button', { name: 'Draw today’s card' })).toHaveCount(0);
  expect(sent).toHaveLength(1);
  expect(sent[0].topic).toBe('career');
  expect(sent[0].date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
});

const VIEW = {
  id: 'rd_note', type: 'tarot', category: 'card_tools', question: null, status: 'new',
  createdAt: '2026-12-17T00:00:00.000Z', owned: true, mine: true, shareKey: null,
  outcomeNote: null, outcomeAt: null,
  resultBasic: { deck: 'tarot', cards: [{ position: 'Draw', card: { name: 'The Star', meaning: 'Hope.', reversed: false } }] },
  simpleReport: 'A short report.', detailedUnlocked: false, detailedPaid: false, detailedReport: null,
  deepInsights: { ordered: false, paid: false, ready: false, pending: false, submitted: false },
  pricing: null,
};

test('what came of a reading can be written down and is kept', async ({ page }) => {
  await signedIn(page);
  await page.route('**/api/readings/rd_note', (route) => json(route, 200, { data: VIEW }));
  let sent = '';
  await page.route('**/api/readings/rd_note/outcome', (route) => {
    sent = route.request().postDataJSON().note;
    return json(route, 200, { data: { outcomeNote: sent, outcomeAt: '2026-12-20T00:00:00.000Z' } });
  });
  await page.goto('/readings/rd_note');
  await page.getByLabel('What happened later?').fill('It worked out.');
  await page.getByRole('button', { name: 'Save note' }).click();
  await expect(page.getByText('Saved. Only you can see this.')).toBeVisible();
  expect(sent).toBe('It worked out.');
});
