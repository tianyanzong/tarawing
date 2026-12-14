import { expect, test } from '@playwright/test';
// Generated from server/domain/astrology/yearAhead with a fixed birth and start.
import year from './fixtures/year-chart.json';

test('the year ahead shows the wheel and a table for each month, on a phone too', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  let sent: Record<string, unknown> = {};
  await page.route('**/api/readings', (route) => {
    sent = route.request().postDataJSON();
    return route.fulfill({
      status: 201, contentType: 'application/json', body: JSON.stringify({ data: { id: 'rd_year', resultBasic: year } }),
    });
  });
  await page.route('**/api/readings/rd_year', (route) => route.fulfill({
    status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Not needed here.' }),
  }));

  await page.goto('/astrology?mode=yearly');
  await page.getByLabel('Birth date').fill('1992-04-18');
  await page.getByLabel('Starting from').fill('2027-01-01');
  await page.getByRole('button', { name: 'Show my year' }).click();

  await expect(page.getByRole('img', { name: /Natal chart wheel/ })).toBeVisible();
  expect(sent.type).toBe('astrology_yearly');
  expect(sent.transitDate).toBe('2027-01-01');
  await expect(page.getByRole('table', { name: 'January 2027' })).toBeVisible();
  await expect(page.getByRole('table', { name: 'December 2027' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
});

test('ticking the relationship report asks for the longer reading', async ({ page }) => {
  let sent: Record<string, unknown> = {};
  await page.route('**/api/readings', (route) => {
    sent = route.request().postDataJSON();
    return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Not needed here.' }) });
  });

  await page.goto('/astrology?mode=synastry');
  await page.getByLabel('Birth date').first().fill('1992-04-18');
  await page.getByLabel('Birth date').last().fill('1990-01-05');
  await page.getByLabel(/Relationship report/).check();
  await page.getByRole('button', { name: 'Compare charts' }).click();

  await expect(page.getByText('Not needed here.')).toBeVisible();
  expect(sent.type).toBe('astrology_relationship');
});
