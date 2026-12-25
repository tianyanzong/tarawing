import { expect, test } from '@playwright/test';

test('an address that cannot be decoded is refused, not a server error', async ({ request }) => {
  for (const path of ['/library/%FF', '/library/%zz', '/library/%E0%A4%A', '/share/%FF']) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(400);
    expect(await response.text()).toContain('address');
  }
});

test('an address with an escape in it still reaches its page', async ({ request }) => {
  expect((await request.get('/library/the%2Dfool')).status()).toBe(200);
});
