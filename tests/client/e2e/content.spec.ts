import { expect, test } from '@playwright/test';
// The answers come from fixtures/siteApi.mjs: these pages are made on the server.

test('the library, an article and the FAQ arrive with their text, before any script', async ({ request }) => {
  for (const [path, texts] of Object.entries({
    '/library': ['The Fool sets out', '/library/the-fool'],
    '/library/the-fool': ['Every journey starts with a step off the edge.', '<title>The Fool sets out — Tarawing</title>'],
    '/faq': ['Is drawing free?', 'Yes, every draw is free.', 'help@example.test'],
  })) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
    const html = await response.text();
    for (const text of texts) expect(html, path).toContain(text);
    expect(html, path).not.toContain('Loading…');
  }
});

test('an article that does not exist is a 404, and one that cannot be loaded is an error', async ({ request }) => {
  expect((await request.get('/library/gone')).status()).toBe(404);
  expect((await request.get('/library/broken')).status()).toBe(500);
});

test('opening one question closes the other', async ({ page }) => {
  await page.goto('/faq');
  const [first, second] = [page.getByText('Yes, every draw is free.'), page.getByText('Only in your own history.')];
  await expect(first).toBeHidden();
  await page.getByText('Is drawing free?').click();
  await expect(first).toBeVisible();
  await page.getByText('Do you keep my question?').click();
  await expect(second).toBeVisible();
  await expect(first).toBeHidden();
});
