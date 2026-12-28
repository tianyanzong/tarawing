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
    status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Not needed here.' }),
  }));
}

async function cast(page: Page) {
  await page.goto('/astrology');
  await page.getByLabel('Birth date').fill('1992-04-18');
  await page.getByRole('button', { name: 'Cast my chart' }).click();
}

const wheel = (page: Page) => page.getByRole('img', { name: /Natal chart wheel/ });

test('a full chart shows the wheel with houses, planets, aspects and matching tables', async ({ page }) => {
  await mockCast(page, charts.full);
  await cast(page);

  await expect(wheel(page)).toBeVisible();
  await expect(page.locator('.chart-wheel__planet')).toHaveCount(charts.full.planets.length);
  await expect(page.locator('.chart-wheel__cusp')).toHaveCount(12);
  await expect(page.locator('.chart-wheel__aspect')).toHaveCount(charts.full.aspects.length);
  await expect(page.getByRole('table', { name: 'Planet positions' }).getByRole('row')).toHaveCount(charts.full.planets.length + 1);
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
  await expect(page.locator('.chart-wheel__planet')).toHaveCount(charts.full.planets.length);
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

test('every field is labelled and the birthplace needs no time zone or offset', async ({ page }) => {
  let sent: Record<string, unknown> = {};
  await mockCast(page, charts.full);
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().endsWith('/api/readings')) sent = request.postDataJSON();
  });
  await page.goto('/astrology');
  await page.getByLabel('Birth date').fill('1992-04-18');
  await page.getByLabel('Birth time').fill('08:30');
  await page.getByLabel('Latitude').fill('-33.8688');
  await page.getByLabel('Longitude').fill('151.2093');
  await expect(page.getByLabel('Time zone')).toHaveValue('');
  await expect(page.getByLabel('UTC offset in minutes')).toHaveValue('');
  await expect(page.getByLabel('Your question')).toBeVisible();
  await page.getByRole('button', { name: 'Cast my chart' }).click();

  await expect(page.getByText('Australia/Sydney (UTC+10:00), detected from the birthplace')).toBeVisible();
  expect(sent).not.toHaveProperty('timeZone');
  expect(sent).not.toHaveProperty('timezoneOffsetMinutes');
});

test('a chosen time zone and a manual offset are sent', async ({ page }) => {
  let sent: Record<string, unknown> = {};
  await mockCast(page, charts.full);
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().endsWith('/api/readings')) sent = request.postDataJSON();
  });
  await page.goto('/astrology');
  await page.getByLabel('Birth date').fill('1992-04-18');
  await page.getByLabel('Time zone').fill('Asia/Shanghai');
  await page.getByLabel('UTC offset in minutes').fill('345');
  await page.getByRole('button', { name: 'Cast my chart' }).click();

  await expect(wheel(page)).toBeVisible();
  expect(sent).toMatchObject({ timeZone: 'Asia/Shanghai', timezoneOffsetMinutes: 345 });
});

test('the wheel marks Chiron, the node, retrograde bodies and aspects to the angles', async ({ page }) => {
  await mockCast(page, charts.full);
  await cast(page);

  const table = page.getByRole('table', { name: 'Planet positions' });
  await expect(table.getByRole('row', { name: /Chiron/ })).toBeVisible();
  await expect(table.getByRole('row', { name: /North Node/ })).toBeVisible();
  const retrograde = charts.full.planets.filter((planet) => planet.retrograde && planet.body !== 'North Node');
  await expect(table.getByText('retrograde', { exact: true })).toHaveCount(retrograde.length);

  // An aspect line to an angle must end where that angle is, not at 0° Aries.
  const toAngle = charts.full.aspects.find((aspect) => aspect.b === 'Ascendant' || aspect.b === 'Midheaven')!;
  const line = page.locator(`.chart-wheel__aspect[data-pair="${toAngle.a}-${toAngle.b}"] .chart-aspect-line`);
  const end = await line.evaluate((node) => [Number(node.getAttribute('x2')), Number(node.getAttribute('y2'))]);
  const point = toAngle.b === 'Ascendant' ? charts.full.ascendant! : charts.full.midheaven!;
  const angle = ((180 + point.longitude - charts.full.ascendant!.longitude) * Math.PI) / 180;
  expect(end[0]).toBeCloseTo(220 + 88 * Math.cos(angle), 1);
  expect(end[1]).toBeCloseTo(220 - 88 * Math.sin(angle), 1);
});

test('the lunar nodes are listed, the true one included, and older charts go without', async ({ page }) => {
  const at = (sign: string, degreeInSign: number) => ({ sign, degreeInSign, longitude: 0 });
  await mockCast(page, {
    ...charts.full,
    nodes: { type: 'mean', north: at('Capricorn', 4.09), south: at('Cancer', 4.09), trueNorth: at('Capricorn', 2.72) },
  });
  await cast(page);
  const nodes = page.getByRole('table', { name: 'Lunar nodes' });
  await expect(nodes.getByRole('row', { name: /South Node \(mean\).*Cancer.*4\.09°/ })).toBeVisible();
  await expect(nodes.getByRole('row', { name: /True North Node.*Capricorn.*2\.72°/ })).toBeVisible();

  await page.unrouteAll();
  await mockCast(page, charts.full);
  await cast(page);
  await expect(wheel(page)).toBeVisible();
  await expect(nodes).toHaveCount(0);
});

test('on a phone the wheel text stays readable', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await mockCast(page, charts.full);
  await cast(page);

  // Rendered pixel size = font size in viewBox units times the drawing's scale.
  const sizes = await page.locator('.chart-wheel').evaluate((svg) => {
    const scale = svg.getBoundingClientRect().width / 440;
    return ['.chart-wheel__degree', '.chart-wheel__house-number', '.chart-wheel__angle']
      .map((selector) => parseFloat(getComputedStyle(svg.querySelector(selector)!).fontSize) * scale);
  });
  for (const size of sizes) expect(size).toBeGreaterThanOrEqual(10);

  // Larger text must not make neighbouring degrees collide.
  const overlaps = await page.locator('.chart-wheel__degree').evaluateAll((nodes) => {
    const boxes = nodes.map((node) => node.getBoundingClientRect());
    return boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => (
      Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1
      && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1
    ))).length;
  });
  expect(overlaps).toBe(0);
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
