import { expect, test } from '@playwright/test';

const pictureOf = (html: string) => /<meta property="og:image" content="([^"]+)"/.exec(html)?.[1].replaceAll('&amp;', '&');

test('a share link has a title and a picture for chats and social sites', async ({ request }, info) => {
  for (const key of ['shr_cards', 'shr_seven', 'shr_chart', 'shr_unanswered']) {
    const html = await (await request.get(`/share/${key}`)).text();
    expect(html).toContain('<meta property="og:title" content="A shared reading"');
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image"');
    expect(html).toContain('noindex');
    const address = new URL(pictureOf(html)!);
    expect(address.origin).toBe('https://tarawing.com');
    const picture = await request.get(address.pathname + address.search);
    expect(picture.status(), key).toBe(200);
    expect(picture.headers()['content-type']).toBe('image/png');
    expect(picture.headers()['cache-control']).toContain('no-store');
    const png = await picture.body();
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
    await info.attach(key, { body: png, contentType: 'image/png' });
    (await import('node:fs')).writeFileSync(info.outputPath(`${key}.png`), png);
  }
});

test('a link that is no longer shared has no picture', async ({ request }) => {
  const address = new URL(pictureOf(await (await request.get('/share/shr_gone')).text())!);
  expect((await request.get(address.pathname + address.search)).status()).toBe(404);
});

test('the API counts the visitor who asks for a picture, and one it refuses gets none', async ({ request }) => {
  const address = new URL(pictureOf(await (await request.get('/share/shr_cards')).text())!);
  const from = async (ip: string) => (await request.get(address.pathname + address.search, { headers: { 'X-Forwarded-For': ip } })).status();
  // The stand-in API refuses this one address only.
  expect(await from('198.51.100.9')).toBe(429);
  expect(await from('198.51.100.10')).toBe(200);
});
