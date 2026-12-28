import { expect, test } from '@playwright/test';

const CHENGDU = {
  name: 'Chengdu', state: 'Sichuan', country: 'China', countryCode: 'CN',
  label: 'Chengdu, Sichuan, China', latitude: 30.667, longitude: 104.067, timeZone: 'Asia/Shanghai',
};

test('choosing a city fills in where and when zone, and can still be edited', async ({ page }) => {
  const searched: string[] = [];
  let sent: Record<string, unknown> | undefined;
  await page.route('**/api/places**', (route) => {
    searched.push(new URL(route.request().url()).searchParams.get('q') || '');
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [CHENGDU] }) });
  });
  await page.route('**/api/readings', (route) => {
    sent = route.request().postDataJSON();
    return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'Stop here.' }) });
  });

  await page.goto('/astrology');
  await page.getByLabel('Birth date').fill('1992-04-18');
  const place = page.getByRole('combobox', { name: /Birthplace/ });
  await place.fill('成都');
  await page.getByRole('option', { name: 'Chengdu, Sichuan, China' }).click();

  await expect(place).toHaveValue('Chengdu, Sichuan, China');
  await expect(page.getByLabel(/Latitude/)).toHaveValue('30.667');
  await expect(page.getByLabel('Longitude')).toHaveValue('104.067');
  await expect(page.getByLabel(/Time zone/)).toHaveValue('Asia/Shanghai');
  // Longer than the pause before a search: choosing must not search again.
  await page.waitForTimeout(600);
  await expect(page.getByRole('option')).toHaveCount(0);
  expect(searched).toEqual(['成都']);

  await page.getByLabel('Longitude').fill('104.1');
  await page.getByRole('button', { name: 'Cast my chart' }).click();
  await expect.poll(() => sent).toMatchObject({ latitude: 30.667, longitude: 104.1, timeZone: 'Asia/Shanghai' });
});

test('a failed search leaves the form usable', async ({ page }) => {
  await page.route('**/api/places**', (route) => route.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify({ error: 'Too many requests.' }) }));
  await page.goto('/astrology');
  await page.getByRole('combobox', { name: /Birthplace/ }).fill('Lon');
  await expect(page.getByText('City search is unavailable')).toBeVisible();
  await page.getByLabel(/Latitude/).fill('51.5');
  await expect(page.getByLabel(/Latitude/)).toHaveValue('51.5');
});

test('a city on Xinjiang time offers Beijing time in one click', async ({ page }) => {
  await page.goto('/astrology');
  const zone = page.getByLabel(/Time zone/);
  const beijing = page.getByRole('button', { name: 'Use Beijing time' });
  await expect(beijing).toHaveCount(0);
  await zone.fill('Asia/Urumqi');
  await expect(page.getByText(/Many records in Xinjiang use Beijing time/)).toBeVisible();
  await beijing.click();
  await expect(zone).toHaveValue('Asia/Shanghai');
  await expect(beijing).toHaveCount(0);
});
