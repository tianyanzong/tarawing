import { expect, test, type Page, type Route } from '@playwright/test';

const json = (route: Route, status: number, body: unknown) => route.fulfill({
  status, contentType: 'application/json', body: JSON.stringify(body),
});

const FOOL = { name: 'The Fool', meaning: 'New beginnings.', arcana: 'major', num: 0 };
const RIDER = { name: 'Rider', meaning: 'News.', n: 1 };
// An image address that only that deck's manifest holds. (The bare file names
// are also in the page's resolver, so they would not tell the scripts apart.)
const MARKERS = { tarot: 'media/17-TheStar.', playing: 'media/king_of_hearts.', lenormand: 'media/22_path.' };

async function mockDraw(page: Page, card: object) {
  await page.route('**/api/readings', (route) => json(route, 201, {
    data: { id: 'rd_1', resultBasic: { spread: 'x', label: 'x', deck: 'x', cards: [{ position: 'Draw', card }] } },
  }));
  await page.route('**/api/readings/rd_1', (route) => json(route, 503, { error: 'Not needed here.' }));
}

/** The decks whose manifest has been downloaded, read from the scripts themselves. */
function watchDecks(page: Page) {
  const seen = new Set<string>();
  const reading: Array<Promise<void>> = [];
  page.on('response', (response) => {
    if (!/\/_next\/static\/chunks\/.*\.js/.test(response.url())) return;
    reading.push(response.text().then((text) => {
      for (const [deck, marker] of Object.entries(MARKERS)) if (text.includes(marker)) seen.add(deck);
    }).catch(() => {}));
  });
  return async () => {
    await page.waitForLoadState('networkidle');
    await Promise.all(reading);
    return [...seen].sort();
  };
}

const loadedArt = (page: Page) => page.locator('.card-art-image.is-loaded');
const draw = (page: Page) => page.getByRole('button', { name: 'Draw', exact: true }).click();

for (const path of ['/', '/tarot', '/spreads', '/astrology']) {
  test(`${path} loads no card art manifest before a card is shown`, async ({ page }) => {
    const decks = watchDecks(page);
    await page.goto(path);
    expect(await decks()).toEqual([]);
  });
}

test('a tarot draw loads only the tarot manifest', async ({ page }) => {
  await mockDraw(page, FOOL);
  const decks = watchDecks(page);
  await page.goto('/tarot');
  await draw(page);
  await expect(loadedArt(page)).toHaveCount(1);
  expect(await decks()).toEqual(['tarot']);
});

test('a Lenormand spread loads only the Lenormand manifest', async ({ page }) => {
  await mockDraw(page, RIDER);
  const decks = watchDecks(page);
  await page.goto('/spreads');
  await page.getByRole('button', { name: 'Deal the Lenormand Pair' }).click();
  await expect(loadedArt(page)).toHaveCount(1);
  expect(await decks()).toEqual(['lenormand']);
});

test('while the manifest is on its way the card keeps its height', async ({ page }) => {
  await mockDraw(page, FOOL);
  await page.goto('/tarot');
  await page.waitForLoadState('networkidle');
  let release!: () => void;
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route('**/_next/static/chunks/*.js', async (route) => { await held; await route.continue(); });
  await draw(page);

  const stage = page.locator('.card-art-stage');
  await expect(stage).toHaveAttribute('aria-busy', 'true');
  const before = (await stage.boundingBox())!.height;
  release();
  await expect(loadedArt(page)).toHaveCount(1);
  // The card is still sliding in, so allow for rounding in the measured box.
  expect((await stage.boundingBox())!.height).toBeCloseTo(before, 1);
});

test('a manifest that cannot be loaded leaves a readable card, and the next draw retries', async ({ page }) => {
  await mockDraw(page, FOOL);
  await page.goto('/tarot');
  await page.waitForLoadState('networkidle');
  let blocked = true;
  await page.route('**/_next/static/chunks/*.js', async (route) => {
    if (blocked) return route.abort();
    return route.continue();
  });
  await draw(page);
  await expect(page.getByRole('img', { name: 'The Fool artwork unavailable' })).toBeVisible();
  await expect(page.locator('.tarot-card .name')).toHaveText('The Fool');

  blocked = false;
  await draw(page);
  await expect(loadedArt(page)).toHaveCount(1);
});

test('the homepage artwork is sent as AVIF, and as WebP to browsers without it', async ({ page, request }) => {
  const artwork = page.waitForResponse((response) => response.url().includes('three-engines'));
  await page.goto('/');
  const response = await artwork;
  expect(response.headers()['content-type']).toBe('image/avif');
  expect(response.url()).toContain('q=85');

  const older = await request.get(response.url(), { headers: { accept: 'image/webp,image/*' } });
  expect(older.headers()['content-type']).toBe('image/webp');
});

test('fonts come from this site and the three families are in use', async ({ page }) => {
  const outside: string[] = [];
  page.on('request', (request) => {
    if (/fonts\.(googleapis|gstatic)\.com/.test(request.url())) outside.push(request.url());
  });
  await page.goto('/tarot');
  await page.waitForLoadState('networkidle');
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  expect(outside).toEqual([]);

  const used = await page.evaluate(async () => {
    await document.fonts.ready;
    const loaded = [...document.fonts].filter((face) => face.status === 'loaded').map((face) => face.family.replace(/"/g, ''));
    const first = (selector: string) => getComputedStyle(document.querySelector(selector)!)
      .fontFamily.split(',')[0].replace(/"/g, '').trim();
    return { loaded, body: first('body'), heading: first('h1'), spotlight: first('.spotlight-word') };
  });
  expect(used.body).toMatch(/Inter/);
  expect(used.heading).toMatch(/Fraunces/);
  expect(used.spotlight).toMatch(/Pirata/);
  for (const family of [used.body, used.heading, used.spotlight]) expect(used.loaded).toContain(family);
});

for (const [name, viewport] of [['desktop', { width: 1280, height: 900 }], ['phone', { width: 390, height: 844 }]] as const) {
  test(`the header logo is a full-size AVIF, downloaded once (${name})`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const downloads: Array<{ url: string; type: string; bytes: Promise<number> }> = [];
    page.on('response', (response) => {
      if (!response.url().includes('logo-horizontal')) return;
      downloads.push({
        url: response.url(),
        type: response.headers()['content-type'],
        bytes: response.body().then((body) => body.length),
      });
    });
    await page.goto('/tarot');
    await page.waitForLoadState('networkidle');

    expect(downloads.map((item) => item.url)).toEqual([expect.stringMatching(/logo-horizontal\.\w+\.avif$/)]);
    expect(downloads[0].type).toBe('image/avif');
    expect(await downloads[0].bytes).toBeLessThan(60_000);

    const logo = page.locator('img.brand-logo--horizontal');
    await expect.poll(() => logo.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(1391);
    await expect(logo).toHaveCSS('height', name === 'desktop' ? '84px' : '68px');
    // Browsers without AVIF fall back to the original file.
    await expect(logo).toHaveAttribute('src', /logo-horizontal\.\w+\.webp$/);
  });
}
