import { expect, test, type Page } from '@playwright/test';
// Generated from server/services/astrologyService with fixed births.
import charts from './fixtures/paired-charts.json';

async function mockCast(page: Page, result: unknown) {
  const sent: Array<Record<string, any>> = [];
  await page.route('**/api/readings', (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({ data: { id: 'rd_pair', resultBasic: result } }),
    });
  });
  await page.route('**/api/readings/rd_pair', (route) => route.fulfill({
    status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Not needed here.' }),
  }));
  return sent;
}

const wheel = (page: Page) => page.getByRole('img', { name: /Comparison chart wheel/ });
const rows = (page: Page, name: string) => page.getByRole('table', { name, exact: true }).getByRole('row');

test('transits: birth data and a date give two rings and transit tables', async ({ page }) => {
  const sent = await mockCast(page, charts.transit);
  await page.goto('/astrology');
  await page.getByRole('button', { name: 'Transits' }).click();
  await expect(page.getByLabel('Transit date')).not.toHaveValue('');
  await page.getByLabel('Birth date').fill('1992-04-18');
  await page.getByLabel('Transit date').fill('2024-06-21');
  await page.getByRole('button', { name: 'Show transits' }).click();

  await expect(wheel(page)).toBeVisible();
  expect(sent[0]).toMatchObject({ type: 'astrology_transit', birthDate: '1992-04-18', transitDate: '2024-06-21' });
  await expect(page.locator('.chart-wheel__planet')).toHaveCount(charts.transit.natal.planets.length);
  await expect(page.locator('.chart-wheel__outer')).toHaveCount(charts.transit.transit.planets.length);
  await expect(page.locator('.chart-wheel__aspect')).toHaveCount(charts.transit.aspects.length);
  await expect(page.locator('.chart-wheel__outer-angle')).toHaveCount(0);
  await expect(rows(page, 'Transit positions')).toHaveCount(charts.transit.transit.planets.length + 1);
  await expect(rows(page, 'Transit aspects')).toHaveCount(charts.transit.aspects.length + 1);
  await expect(page.getByText('Inner ring: birth chart. Outer ring: 2024-06-21.')).toBeVisible();
});

test('synastry: two people are sent separately and compared', async ({ page }) => {
  const sent = await mockCast(page, charts.synastry);
  await page.goto('/astrology?mode=synastry');
  await expect(page.getByText('only with their permission')).toBeVisible();
  const you = page.getByRole('group', { name: 'You' });
  const other = page.getByRole('group', { name: 'The other person' });
  await you.getByLabel('Name').fill('Ada');
  await you.getByLabel('Birth date').fill('1992-04-18');
  await other.getByLabel('Name').fill('Ben');
  await other.getByLabel('Birth date').fill('1990-11-02');
  await other.getByLabel('Birth time').fill('17:45');
  await page.getByRole('button', { name: 'Compare charts' }).click();

  await expect(wheel(page)).toBeVisible();
  expect(sent[0]).toMatchObject({
    type: 'astrology_synastry', name: 'Ada', birthDate: '1992-04-18',
    partner: { name: 'Ben', birthDate: '1990-11-02', birthTime: '17:45' },
  });
  await expect(rows(page, 'Aspects between the charts')).toHaveCount(charts.synastry.aspects.length + 1);
  await expect(page.getByRole('table', { name: "Ada's planets in Ben's houses" })).toBeVisible();
  await expect(page.getByRole('table', { name: "Ben's planets in Ada's houses" })).toBeVisible();
  await expect(page.getByText(/score|% compatible/i)).toHaveCount(0);

  // The second person's angles are drawn too, in their own color.
  const theirs = page.locator('.chart-wheel__outer-angle');
  await expect(theirs).toHaveCount(2);
  await expect(theirs.locator('text')).toHaveText(['ASC', 'MC']);
  const fill = (selector: string) => page.locator(selector).first().evaluate((node) => getComputedStyle(node).fill);
  expect(await fill('.chart-wheel__outer-angle text')).not.toBe(await fill('.chart-wheel__angle'));
  await expect(page.getByText('Blue ASC and MC belong to Ben.')).toBeVisible();
  // So every aspect in the table now has a line.
  await expect(page.locator('.chart-wheel__aspect')).toHaveCount(charts.synastry.aspects.length);

  const toAngle = charts.synastry.aspects.find((aspect) => aspect.b === 'Ascendant' || aspect.b === 'Midheaven')!;
  const point = toAngle.b === 'Ascendant' ? charts.synastry.second.chart.ascendant! : charts.synastry.second.chart.midheaven!;
  const angle = ((180 + point.longitude - charts.synastry.first.chart.ascendant!.longitude) * Math.PI) / 180;
  const end = await page.locator(`.chart-wheel__aspect[data-pair="${toAngle.a}-${toAngle.b}"] .chart-aspect-line`)
    .evaluate((node) => [Number(node.getAttribute('x2')), Number(node.getAttribute('y2'))]);
  expect(end[0]).toBeCloseTo(220 + 70 * Math.cos(angle), 1);
  expect(end[1]).toBeCloseTo(220 - 70 * Math.sin(angle), 1);

  // The four angle labels stay apart.
  const overlaps = await page.locator('.chart-wheel__angle, .chart-wheel__outer-angle text').evaluateAll((nodes) => {
    const boxes = nodes.map((node) => node.getBoundingClientRect());
    return boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => (
      Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1
      && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1
    ))).length;
  });
  expect(overlaps).toBe(0);
});

test('synastry without the partner\'s birth time explains the missing houses', async ({ page }) => {
  await mockCast(page, charts.synastryNoTime);
  await page.goto('/astrology?mode=synastry');
  await page.getByRole('group', { name: 'You' }).getByLabel('Birth date').fill('1992-04-18');
  await page.getByRole('group', { name: 'The other person' }).getByLabel('Birth date').fill('1990-11-02');
  await page.getByRole('button', { name: 'Compare charts' }).click();

  await expect(wheel(page)).toBeVisible();
  await expect(page.getByRole('table', { name: "Ada's planets in Ben's houses" })).toHaveCount(0);
  await expect(page.getByText("Ben has no houses without a birth time and place.")).toBeVisible();
  await expect(page.locator('.chart-wheel__outer-angle')).toHaveCount(0);
  await expect(page.getByText(/Blue ASC and MC/)).toHaveCount(0);
});

test('synastry needs both birth dates before it asks the server', async ({ page }) => {
  const sent = await mockCast(page, charts.synastry);
  await page.goto('/astrology?mode=synastry');
  await page.getByRole('group', { name: 'You' }).getByLabel('Birth date').fill('1992-04-18');
  await page.getByRole('button', { name: 'Compare charts' }).click();
  await expect(page.getByText('Both birth dates are required.')).toBeVisible();
  expect(sent).toHaveLength(0);
});

test('both new views fit a phone screen', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await mockCast(page, charts.synastry);
  await page.goto('/astrology?mode=synastry');
  await page.getByRole('group', { name: 'You' }).getByLabel('Birth date').fill('1992-04-18');
  await page.getByRole('group', { name: 'The other person' }).getByLabel('Birth date').fill('1990-11-02');
  await page.getByRole('button', { name: 'Compare charts' }).click();
  await expect(wheel(page)).toBeVisible();
  expect((await wheel(page).boundingBox())!.width).toBeLessThanOrEqual(320);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
  await page.getByRole('button', { name: 'Transits' }).click();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
});

for (const type of ['transit', 'synastry'] as const) {
  test(`the saved reading page opens a ${type} reading`, async ({ page }) => {
    await page.route('**/api/readings/rd_saved', (route) => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: {
          id: 'rd_saved', type: `astrology_${type}`, category: type, question: null, status: 'new',
          createdAt: '2026-11-28T00:00:00.000Z', owned: true, resultBasic: charts[type], simpleReport: null,
          detailedUnlocked: false, detailedReport: null,
          detailPayment: { orderId: null, orderStatus: null, amountCents: null },
          deepInsights: { ordered: false, paid: false, ready: false, pending: false, submitted: false, report: null, orderId: null, orderStatus: null },
          pricing: { detailCents: 599, deepInsightsCents: 999 },
        },
      }),
    }));
    await page.goto('/readings/rd_saved');
    await expect(wheel(page)).toBeVisible();
  });
}

test('the admin can price transits and synastry', async ({ page }) => {
  const price = { detail: 599, deepInsights: 999 };
  const settings = {
    siteName: 'Tarawing', tagline: '', donationEnabled: false, donationMessage: '', supportEmail: 'a@example.com',
    requireEmailVerification: false,
    pricing: { tarot: price, astrology: price, spreads: price, transit: price, synastry: price },
    aiMechanism: { autoGenerateOnPayment: true, endpoints: [] }, paymentMethods: [],
    emailTemplates: [], pdfTemplates: [], freeformTemplates: [],
    smtp: { enabled: false, host: '', port: 587, secure: false, username: '', fromName: 'Tarawing', fromEmail: '', replyTo: '', publicSiteUrl: 'http://localhost:3300' },
  };
  let saved: any;
  await page.addInitScript(() => localStorage.setItem('tarawing_admin_session', 'preview'));
  await page.route('**/api/admin/me', (route) => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ data: { id: 'adm', username: 'a', role: 'super', permissions: [], isSuper: true } }),
  }));
  await page.route('**/api/admin/settings', (route) => {
    if (route.request().method() === 'PUT') saved = route.request().postDataJSON();
    return route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({ data: route.request().method() === 'PUT' ? { settings } : settings }),
    });
  });
  await page.goto('/admin/settings');
  await page.getByRole('button', { name: 'Report pricing' }).click();
  const transitRow = page.getByRole('row', { name: /Transits/ });
  await expect(page.getByRole('row', { name: /Synastry/ })).toBeVisible();
  await transitRow.getByLabel('Transits Deep Insights price').fill('7.5');
  await page.getByRole('button', { name: /^Save/ }).first().click();
  await expect.poll(() => saved?.pricing?.transit?.deepInsights).toBe(750);
});

test('transit aspects say whether they are closing, and older charts say nothing', async ({ page }) => {
  const [first, second, third, ...rest] = charts.transit.aspects;
  await mockCast(page, {
    ...charts.transit,
    aspects: [{ ...first, phase: 'applying' }, { ...second, phase: 'separating' }, { ...third, phase: null }, ...rest],
  });
  const show = async () => {
    await page.goto('/astrology?mode=transit');
    await page.getByLabel('Birth date').fill('1992-04-18');
    await page.getByRole('button', { name: 'Show transits' }).click();
    await expect(wheel(page)).toBeVisible();
  };
  await show();
  await expect(rows(page, 'Transit aspects').nth(1)).toContainText(`${first.orb}° applying`);
  await expect(rows(page, 'Transit aspects').nth(2)).toContainText(`${second.orb}° separating`);
  await expect(rows(page, 'Transit aspects').nth(3).getByRole('cell').last()).toHaveText(`${third.orb}°`);
  await expect(page.getByText(/Applying: still moving towards the exact angle/)).toBeVisible();
  await expect(page.locator('.chart-wheel__aspect title').first()).toHaveText(/\(orb [\d.]+°, applying\)/);

  await page.unrouteAll();
  await mockCast(page, charts.transit);
  await show();
  await expect(page.getByText(/Applying: still moving/)).toHaveCount(0);
});
