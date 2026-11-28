import { expect, test, type Page } from '@playwright/test';
// Generated from server/services/astrologyService with a fixed birth.
import charts from './fixtures/natal-charts.json';

async function mockCast(page: Page, chart: unknown) {
  await page.route('**/api/readings', (route) => route.fulfill({
    status: 201,
    contentType: 'application/json',
    body: JSON.stringify({ data: { id: 'rd_chart', resultBasic: chart } }),
  }));
  await page.route('**/api/readings/rd_chart', (route) => route.fulfill({
    status: 404, contentType: 'application/json', body: JSON.stringify({ error: 'Not needed here.' }),
  }));
}

async function cast(page: Page) {
  await page.goto('/astrology');
  // The form labels are not linked to their inputs, so select by type.
  await page.locator('input[type="date"]').fill('1992-04-18');
  await page.getByRole('button', { name: 'Cast my chart' }).click();
}

const wheel = (page: Page) => page.getByRole('img', { name: /Natal chart wheel/ });

test('a full chart shows the wheel with houses, planets, aspects and matching tables', async ({ page }) => {
  await mockCast(page, charts.full);
  await cast(page);

  await expect(wheel(page)).toBeVisible();
  await expect(page.locator('.chart-wheel__planet')).toHaveCount(10);
  await expect(page.locator('.chart-wheel__cusp')).toHaveCount(12);
  await expect(page.locator('.chart-wheel__aspect')).toHaveCount(charts.full.aspects.length);
  await expect(page.getByRole('table', { name: 'Planet positions' }).getByRole('row')).toHaveCount(11);
  await expect(page.getByRole('table', { name: 'Placidus houses' }).getByRole('row')).toHaveCount(13);
  await expect(page.getByRole('table', { name: 'Aspects' }).getByRole('row')).toHaveCount(charts.full.aspects.length + 1);
  await expect(page.getByText('Midheaven', { exact: true })).toBeVisible();

  // The Ascendant is drawn on the left edge of the wheel.
  const box = (await wheel(page).boundingBox())!;
  const marker = (await page.locator('.chart-wheel__angle', { hasText: 'ASC' }).boundingBox())!;
  expect(marker.x + marker.width / 2).toBeLessThan(box.x + box.width * 0.2);
  expect(Math.abs(marker.y + marker.height / 2 - (box.y + box.height / 2))).toBeLessThan(box.height * 0.08);
});

test('without a birth time there are no houses and the page says why', async ({ page }) => {
  await mockCast(page, charts.noTime);
  await cast(page);

  await expect(wheel(page)).toBeVisible();
  await expect(page.locator('.chart-wheel__planet')).toHaveCount(10);
  await expect(page.locator('.chart-wheel__cusp')).toHaveCount(0);
  await expect(page.getByText('0° Aries is on the left')).toBeVisible();
  await expect(page.getByText(/No birth time given/)).toBeVisible();
  await expect(page.getByRole('table', { name: /houses/i })).toHaveCount(0);
});

test('the wheel and tables fit a phone screen', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await mockCast(page, charts.full);
  await cast(page);

  await expect(wheel(page)).toBeVisible();
  expect((await wheel(page).boundingBox())!.width).toBeLessThanOrEqual(320);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
});

for (const { label, resultBasic, wheels } of [
  { label: 'a new chart', resultBasic: charts.full, wheels: 1 },
  {
    label: 'a chart saved in the old shape',
    resultBasic: {
      sun: { sign: 'Aries', degreeInSign: 28.4, longitude: 28.4 },
      moon: { sign: 'Cancer', degreeInSign: 12.7, longitude: 102.7 },
      ascendant: null, caveats: [], planetsNote: 'Sun and Moon only.',
    },
    wheels: 0,
  },
]) {
  test(`the saved reading page opens ${label}`, async ({ page }) => {
    await page.route('**/api/readings/rd_saved', (route) => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: {
          id: 'rd_saved', type: 'astrology_natal', category: 'astrology', question: null, status: 'new',
          createdAt: '2026-11-28T00:00:00.000Z', owned: true, resultBasic, simpleReport: null,
          detailedUnlocked: false, detailedReport: null,
          detailPayment: { orderId: null, orderStatus: null, amountCents: null },
          deepInsights: { ordered: false, paid: false, ready: false, pending: false, submitted: false, report: null, orderId: null, orderStatus: null },
          pricing: { detailCents: 599, deepInsightsCents: 999 },
        },
      }),
    }));
    await page.goto('/readings/rd_saved');

    await expect(page.getByText(/Aries/).first()).toBeVisible();
    await expect(wheel(page)).toHaveCount(wheels);
  });
}
