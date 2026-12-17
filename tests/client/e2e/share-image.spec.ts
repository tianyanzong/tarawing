import { expect, test, type Page, type Route } from '@playwright/test';
import { readFileSync } from 'node:fs';

const json = (route: Route, status: number, body: unknown) => route.fulfill({
  status, contentType: 'application/json', body: JSON.stringify(body),
});

const card = (position: string, name: string, num: number, reversed = false) => ({
  position, card: { name, meaning: 'Meaning.', reversed, arcana: 'major', num },
});

const view = (over: object) => ({
  id: 'rd_img', type: 'holy_triangle', category: 'spreads', question: 'A private question', status: 'new',
  createdAt: '2026-12-17T00:00:00.000Z', owned: true, mine: false, shareKey: null,
  outcomeNote: null, outcomeAt: null,
  resultBasic: { spread: 'holy_triangle', deck: 'tarot', cards: [card('Past', 'The Star', 17), card('Present', 'The Sun', 19, true), card('Future', 'The World', 21)] },
  simpleReport: 'A short report.', detailedUnlocked: false, detailedPaid: false, detailedReport: null,
  deepInsights: { ordered: false, paid: false, ready: false, pending: false, submitted: false },
  pricing: null,
  ...over,
});

async function open(page: Page, over: object = {}) {
  await page.route('**/api/**', (route) => json(route, 200, { data: [] }));
  await page.route('**/api/readings/rd_img', (route) => json(route, 200, { data: view(over) }));
  await page.goto('/readings/rd_img');
}

test('a card reading can be saved as a picture', async ({ page }) => {
  await open(page);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Create share image' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('tarawing-holy-triangle.png');
  const png = readFileSync(await file.path());
  // Width and height sit at fixed offsets in a PNG header.
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 1350]);
});

test('there is no picture button for a chart or for someone else’s reading', async ({ page }) => {
  await open(page, { type: 'astrology_natal', resultBasic: { sun: { sign: 'Leo' } } });
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Create share image' })).toHaveCount(0);
  await page.unrouteAll();
  await open(page, { owned: false, resultBasic: null });
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Create share image' })).toHaveCount(0);
});
