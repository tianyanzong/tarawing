import { expect, test, type Page, type Route } from '@playwright/test';

const USER = { id: 'usr_search', name: 'Reader', email: 'reader@tarawing.app', role: 'normal', createdAt: '2026-11-29T00:00:00.000Z' };
const json = (route: Route, status: number, body: unknown) => route.fulfill({
  status, contentType: 'application/json', body: JSON.stringify(body),
});
const row = (id: string, question: string) => ({
  id, type: 'tarot', category: 'tarot', question, status: 'new', detailedReportReady: false, deepInsightsReady: false,
  createdAt: '2026-12-01T08:00:00.000Z',
});
const ALL = [row('rd_1', 'Should I move to Lisbon?'), row('rd_2', 'What about work?')];

test.use({ timezoneId: 'Asia/Shanghai' });

/** The dashboard of somebody with two readings; returns every question put to the list. */
async function open(page: Page) {
  const asked: URLSearchParams[] = [];
  await page.route('**/api/**', (route) => json(route, 200, { data: [] }));
  await page.route('**/api/auth/me', (route) => json(route, 200, { data: USER }));
  await page.route(/\/api\/readings(\?.*)?$/, (route) => {
    const query = new URL(route.request().url()).searchParams;
    asked.push(query);
    if (query.get('q') === 'broken') return json(route, 500, { error: 'Internal server error.' });
    if (query.get('cursor')) return json(route, 200, { data: { items: [row('rd_3', 'An older Lisbon one')], nextCursor: null } });
    const q = query.get('q')?.toLowerCase() ?? '';
    return json(route, 200, { data: {
      items: ALL.filter((item) => item.question.toLowerCase().includes(q)), nextCursor: q === 'lisbon' ? 'next' : null,
    } });
  });
  await page.addInitScript(() => window.localStorage.setItem('tarawing_user_session', 'preview-user-token'));
  await page.goto('/dashboard');
  await expect(page.getByText('What about work?')).toBeVisible();
  return asked;
}

test('readings are found by question, type and day, and all come back', async ({ page }) => {
  const asked = await open(page);
  const form = page.getByRole('search', { name: 'Your readings' });
  await form.getByLabel('Question, note or report contains').fill(' Lisbon ');
  await form.getByLabel('Type').selectOption('tarot');
  await form.getByLabel('From date').fill('2026-12-01');
  await form.getByLabel('To date').fill('2026-12-01');
  await form.getByRole('button', { name: 'Search' }).click();
  await expect(page.getByText('What about work?')).toHaveCount(0);
  await expect(page.getByText('Should I move to Lisbon?')).toBeVisible();
  // The whole day, where the visitor is.
  const wanted = { q: 'Lisbon', type: 'tarot', from: '2026-11-30T16:00:00.000Z', to: '2026-12-01T16:00:00.000Z' };
  expect(Object.fromEntries(asked.at(-1)!)).toEqual(wanted);

  // More of what is shown, not of what has been typed since.
  await form.getByLabel('Question, note or report contains').fill('something else');
  await page.getByRole('button', { name: 'Load more readings' }).click();
  await expect(page.getByText('An older Lisbon one')).toBeVisible();
  expect(Object.fromEntries(asked.at(-1)!)).toEqual({ ...wanted, cursor: 'next' });

  await form.getByRole('button', { name: 'Show all' }).click();
  await expect(page.getByText('What about work?')).toBeVisible();
  await expect(form.getByLabel('Question, note or report contains')).toHaveValue('');
  await expect(form.getByRole('button', { name: 'Show all' })).toHaveCount(0);
});

test('nothing found is said so, and a failed search keeps the list', async ({ page }) => {
  await open(page);
  const form = page.getByRole('search', { name: 'Your readings' });
  await form.getByLabel('Question, note or report contains').fill('broken');
  await form.getByRole('button', { name: 'Search' }).click();
  await expect(page.getByText('Internal server error.')).toBeVisible();
  await expect(page.getByText('What about work?')).toBeVisible();
  await form.getByLabel('Question, note or report contains').fill('nowhere');
  await form.getByRole('button', { name: 'Search' }).click();
  await expect(page.getByText('No readings match this search.')).toBeVisible();
  await expect(form).toBeVisible();
});

test('a reading found by its note says so', async ({ page }) => {
  await open(page);
  await page.route(/\/api\/readings\?.*q=Porto/, (route) => json(route, 200, {
    data: { items: [{ ...ALL[1], foundInNote: true }], nextCursor: null },
  }));
  await expect(page.getByText('Found in your note')).toHaveCount(0);
  await page.getByLabel('Question, note or report contains').fill('Porto');
  await page.getByRole('button', { name: 'Search' }).click();
  await expect(page.getByRole('row', { name: /What about work\?/ }).getByText('Found in your note')).toBeVisible();
});

test('a reading found by its report says so', async ({ page }) => {
  await open(page);
  await page.route(/\/api\/readings\?.*q=lantern/, (route) => json(route, 200, {
    data: { items: [{ ...ALL[1], foundInNote: false, foundInReport: true }], nextCursor: null },
  }));
  await page.getByLabel('Question, note or report contains').fill('lantern');
  await page.getByRole('button', { name: 'Search' }).click();
  await expect(page.getByRole('row', { name: /What about work\?/ }).getByText('Found in your report')).toBeVisible();
});

test('the search fits a phone', async ({ page }, info) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await open(page);
  await page.getByRole('search').scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await page.screenshot({ path: info.outputPath('phone.png') });
  await page.setViewportSize({ width: 1200, height: 900 });
  await page.screenshot({ path: info.outputPath('desktop.png') });
});
