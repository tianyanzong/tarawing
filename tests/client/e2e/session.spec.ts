import { expect, test, type Page, type Route } from '@playwright/test';
import charts from './fixtures/natal-charts.json';

const USER = { id: 'usr_session', name: 'Reader', email: 'reader@tarawing.app', role: 'normal', createdAt: '2026-11-29T00:00:00.000Z' };

const json = (route: Route, status: number, body: unknown) => route.fulfill({
  status, contentType: 'application/json', body: JSON.stringify(body),
});

const view = (id: string) => ({
  id, type: 'tarot', category: 'tarot', question: null, status: 'new', createdAt: '2026-11-29T00:00:00.000Z',
  owned: true, resultBasic: null, simpleReport: null, detailedUnlocked: false, detailedReport: null,
  detailPayment: { orderId: null, orderStatus: null, amountCents: null },
  deepInsights: { ordered: false, paid: false, ready: false, pending: false, submitted: false, report: null, orderId: null, orderStatus: null },
  pricing: { detailCents: 299, deepInsightsCents: 499 },
});

interface Server {
  /** Bodies sent to create readings. */
  created: Array<Record<string, any>>;
  /** Ids the server answers 404 for. */
  missing: Set<string>;
  reports: number;
}

/** A stand-in API: numbered readings, their views and anonymous free reports. */
async function mockApi(page: Page): Promise<Server> {
  const server: Server = { created: [], missing: new Set(), reports: 0 };
  await page.route('**/api/auth/me', (route) => json(route, 200, { data: USER }));
  await page.route('**/api/readings', (route) => {
    const body = route.request().postDataJSON() as Record<string, any>;
    server.created.push(body);
    const number = server.created.length;
    const resultBasic = body.type === 'astrology_natal' ? charts.full : {
      spread: body.type, label: 'Preview', deck: 'tarot',
      cards: [{ position: 'Draw', card: { name: `Card ${number}`, meaning: 'Meaning.' } }],
    };
    return json(route, 201, { data: { id: `rd_${number}`, resultBasic } });
  });
  await page.route(/\/api\/readings\/rd_\d+$/, (route) => {
    const id = route.request().url().split('/').pop()!;
    return server.missing.has(id)
      ? json(route, 404, { error: 'Reading not found.' })
      : json(route, 200, { data: view(id) });
  });
  await page.route(/\/api\/readings\/rd_\d+\/simple-report$/, (route) => {
    server.reports += 1;
    return json(route, 200, { data: { simpleReport: 'A short free report.', saved: false } });
  });
  return server;
}

const cardNames = (page: Page) => page.locator('.tarot-card .name');
const history = (page: Page) => page.getByRole('region', { name: 'Earlier in this tab' });
const stored = (page: Page) => page.evaluate(() => window.sessionStorage.getItem('tarawing_session_v1') ?? '');
const draw = (page: Page) => page.getByRole('button', { name: 'Draw', exact: true }).click();

async function signIn(page: Page) {
  await page.evaluate(() => window.localStorage.setItem('tarawing_token', 'preview-user-token'));
  await page.reload();
  await expect(page.getByRole('button', { name: 'Logout' })).toBeVisible();
}

test('a tarot draw, the question and the deck survive a refresh', async ({ page }) => {
  const server = await mockApi(page);
  await page.goto('/tarot');
  await page.getByLabel('Deck').selectOption('playing_cards');
  await page.getByLabel('Your question').fill('Will it rain?');
  await draw(page);
  await expect(cardNames(page)).toHaveText(['Card 1']);

  await page.reload();

  await expect(cardNames(page)).toHaveText(['Card 1']);
  await expect(page.getByLabel('Your question')).toHaveValue('Will it rain?');
  await expect(page.getByLabel('Deck')).toHaveValue('playing_cards');
  await expect(page).toHaveURL(/\?deck=playing_cards$/);
  await expect(page.getByRole('button', { name: 'Generate report' })).toBeVisible();
  expect(server.created).toHaveLength(1);
});

test('the deck also comes back without a URL parameter', async ({ page }) => {
  await mockApi(page);
  await page.goto('/tarot');
  await page.getByLabel('Deck').selectOption('playing_cards');
  await page.goto('/library');
  await page.goto('/tarot');
  await expect(page.getByLabel('Deck')).toHaveValue('playing_cards');
});

test('a spread survives a refresh; picking another spread puts it into the history', async ({ page }) => {
  await mockApi(page);
  await page.goto('/spreads');
  await page.getByLabel('Spread').selectOption('holy_triangle');
  await page.getByRole('button', { name: 'Deal the Holy Triangle' }).click();
  await expect(cardNames(page)).toHaveText(['Card 1']);
  await expect(history(page)).toHaveCount(0);

  await page.reload();
  await expect(cardNames(page)).toHaveText(['Card 1']);
  await expect(page.getByLabel('Spread')).toHaveValue('holy_triangle');

  await page.getByLabel('Spread').selectOption('hexagram');
  await expect(cardNames(page)).toHaveCount(0);
  await expect(history(page).getByRole('link')).toHaveAttribute('href', '/readings/rd_1');
});

test('the astrology tab, chart and birth data survive a refresh and are shared between tabs', async ({ page }) => {
  await mockApi(page);
  await page.goto('/astrology');
  await page.getByLabel('Birth date').fill('1992-04-18');
  await page.getByLabel('Latitude').fill('-33.8688');
  await page.getByRole('button', { name: 'Cast my chart' }).click();
  const wheel = page.getByRole('img', { name: /Natal chart wheel/ });
  await expect(wheel).toBeVisible();

  await page.reload();
  await expect(wheel).toBeVisible();
  await expect(page.getByLabel('Birth date')).toHaveValue('1992-04-18');
  await expect(page.getByLabel('Latitude')).toHaveValue('-33.8688');

  await page.getByRole('button', { name: 'Transits' }).click();
  await expect(page.getByLabel('Birth date')).toHaveValue('1992-04-18');

  await page.getByRole('button', { name: 'Synastry' }).click();
  const you = page.getByRole('group', { name: 'You' });
  const other = page.getByRole('group', { name: 'The other person' });
  await expect(you.getByLabel('Birth date')).toHaveValue('1992-04-18');
  await expect(other.getByLabel('Birth date')).toHaveValue('');
  await you.getByLabel('Name').fill('Ada');
  await other.getByLabel('Name').fill('Ben');
  await other.getByLabel('Birth date').fill('1990-11-02');
  await expect(page).toHaveURL(/\?mode=synastry$/);

  await page.reload();
  await expect(you.getByLabel('Name')).toHaveValue('Ada');
  await expect(other.getByLabel('Name')).toHaveValue('Ben');
  await expect(other.getByLabel('Birth date')).toHaveValue('1990-11-02');
  await page.getByRole('button', { name: 'Natal Chart' }).click();
  await expect(wheel).toBeVisible();
});

test('earlier draws are listed with a link to each, without the one on screen', async ({ page }) => {
  await mockApi(page);
  await page.goto('/tarot');
  await page.getByLabel('Your question').fill('First question');
  await draw(page);
  await expect(cardNames(page)).toHaveText(['Card 1']);
  await page.getByLabel('Your question').fill('Second question');
  await draw(page);
  await expect(cardNames(page)).toHaveText(['Card 2']);

  await expect(history(page).getByRole('listitem')).toHaveCount(1);
  await expect(history(page).getByRole('listitem')).toContainText('First question');
  await expect(history(page).getByRole('link')).toHaveAttribute('href', '/readings/rd_1');
});

test('a free report shown without an account is still there after a refresh', async ({ page }) => {
  const server = await mockApi(page);
  await page.goto('/tarot');
  await draw(page);
  await page.getByRole('button', { name: 'Generate report' }).click();
  await expect(page.getByText('A short free report.')).toBeVisible();

  await page.reload();

  await expect(page.getByText('A short free report.')).toBeVisible();
  expect(server.reports).toBe(1);
});

test('a reading the server no longer has is dropped from the tab', async ({ page }) => {
  const server = await mockApi(page);
  await page.goto('/tarot');
  await draw(page);
  await expect(cardNames(page)).toHaveText(['Card 1']);
  server.missing.add('rd_1');

  await page.reload();

  await expect(page.getByRole('button', { name: 'Draw', exact: true })).toBeEnabled();
  await expect(cardNames(page)).toHaveCount(0);
  await expect(history(page)).toHaveCount(0);
  await expect.poll(() => stored(page)).not.toContain('rd_1');
});

test('anonymous work is kept after signing in, and erased by signing out', async ({ page }) => {
  await mockApi(page);
  await page.goto('/tarot');
  await page.getByLabel('Your question').fill('A private question');
  await draw(page);
  await expect(cardNames(page)).toHaveText(['Card 1']);

  await signIn(page);
  await expect(cardNames(page)).toHaveText(['Card 1']);
  await page.goto('/astrology');
  await page.getByLabel('Birth date').fill('1992-04-18');
  await expect.poll(() => stored(page)).toContain('1992-04-18');

  await page.getByRole('button', { name: 'Logout' }).click();
  await expect(page.getByRole('navigation').getByRole('link', { name: 'Sign in' })).toBeVisible();
  await expect.poll(() => stored(page)).not.toContain('1992-04-18');
  expect(await stored(page)).not.toContain('A private question');

  await page.goto('/tarot');
  await expect(page.getByLabel('Your question')).toHaveValue('');
  await expect(cardNames(page)).toHaveCount(0);
  await expect(history(page)).toHaveCount(0);
});

test('a session that ended before the refresh shows none of the earlier work', async ({ page }) => {
  await mockApi(page);
  await page.goto('/tarot');
  await signIn(page);
  await page.getByLabel('Your question').fill('A private question');
  await draw(page);
  await expect(cardNames(page)).toHaveText(['Card 1']);

  await page.evaluate(() => window.localStorage.removeItem('tarawing_token'));
  await page.reload();

  await expect(page.getByLabel('Your question')).toBeEnabled();
  await expect(page.getByLabel('Your question')).toHaveValue('');
  await expect(cardNames(page)).toHaveCount(0);
  await expect.poll(() => stored(page)).not.toContain('A private question');
});

test('a draw still on its way at sign-out is not kept', async ({ page }) => {
  await mockApi(page);
  let release!: () => void;
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route('**/api/readings', async (route) => {
    await held;
    await json(route, 201, {
      data: { id: 'rd_9', resultBasic: { spread: 'tarot', label: 'Draw', deck: 'tarot', cards: [] } },
    });
  });
  await page.goto('/tarot');
  await signIn(page);
  await page.getByLabel('Your question').fill('A private question');
  const request = page.waitForRequest((r) => r.url().endsWith('/api/readings') && r.method() === 'POST');
  await draw(page);
  await request;

  await page.getByRole('button', { name: 'Logout' }).click();
  await expect(page).toHaveURL(/\/$/);
  const response = page.waitForResponse((r) => r.url().endsWith('/api/readings'));
  release();
  await response;
  await page.getByRole('navigation').getByRole('link', { name: 'Tarot' }).click();

  await expect(page.getByLabel('Your question')).toHaveValue('');
  await expect(history(page)).toHaveCount(0);
  expect(await stored(page)).not.toContain('rd_9');
});

test('drawing still works when the browser refuses storage', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'sessionStorage', {
      configurable: true,
      get() { throw new DOMException('blocked', 'SecurityError'); },
    });
  });
  await mockApi(page);
  await page.goto('/tarot');
  await draw(page);
  await expect(cardNames(page)).toHaveText(['Card 1']);
});

test('the history fits a phone screen', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await mockApi(page);
  await page.goto('/tarot');
  await page.getByLabel('Your question').fill('A very long question without any natural break:'.padEnd(200, 'x'));
  await draw(page);
  await expect(cardNames(page)).toHaveText(['Card 1']);
  await draw(page);
  await expect(history(page)).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
});
