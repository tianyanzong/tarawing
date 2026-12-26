import { expect, test, type Page } from '@playwright/test';
// Generated from server/services/astrologyService with a fixed birth.
import charts from './fixtures/natal-charts.json';

const json = (data: unknown, status = 200) => ({
  status,
  contentType: 'application/json',
  body: JSON.stringify(status < 400 ? { data } : { error: data }),
});

test('an address that does not exist gets a page with a way home', async ({ page }) => {
  const response = await page.goto('/no-such-page');
  expect(response!.status()).toBe(404);
  await expect(page.getByRole('heading', { name: 'This page does not exist' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Back to the home page' })).toHaveAttribute('href', '/');
});

test('a reading or article that cannot be loaded offers a way on', async ({ page }) => {
  await page.route('**/api/readings/rd_gone', (route) => route.fulfill(json('Reading not found.', 404)));
  for (const [path, message] of [['/readings/rd_gone', 'Reading not found.'], ['/library/gone', 'Article not found.']]) {
    await page.goto(path);
    await expect(page.getByText(message)).toBeVisible();
    await expect(page.getByRole('main').getByRole('link', { name: 'Back to the home page' })).toBeVisible();
  }
});

test('a page that crashes keeps the navigation and offers to try again', async ({ page }) => {
  // The stand-in API fails for this one.
  await page.goto('/library/broken');
  await expect(page.getByRole('heading', { name: 'Something went wrong' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  await expect(page.getByRole('navigation').first()).toBeVisible();
});

test('search engines get a sitemap of the public pages', async ({ request }) => {
  const sitemap = await request.get('/sitemap.xml');
  expect(sitemap.status()).toBe(200);
  const xml = await sitemap.text();
  for (const path of ['/tarot', '/astrology', '/spreads', '/library', '/faq', '/terms', '/privacy']) {
    expect(xml).toContain(`${path}</loc>`);
  }
  expect(xml).not.toContain('/admin');
  expect(xml).not.toContain('/dashboard');

  const robots = await (await request.get('/robots.txt')).text();
  expect(robots).toContain('/sitemap.xml');
  expect(robots).toContain('Disallow: /admin');
});

test('public pages have titles of their own', async ({ page }) => {
  const titles: Record<string, string> = {
    '/tarot': 'Tarot', '/astrology': 'Astrology', '/spreads': 'Sacred spreads', '/library': 'Library',
    '/faq': 'FAQ', '/terms': 'Terms', '/privacy': 'Privacy', '/login': 'Sign in', '/register': 'Create account',
    '/forgot-password': 'Reset your password', '/ask': 'Ask a Reader', '/consult': 'Consult',
  };
  for (const [path, title] of Object.entries(titles)) {
    await page.goto(path);
    await expect(page).toHaveTitle(`${title} — Tarawing`);
  }
});

/** The fields on the page that a screen reader would announce without a name. */
const unnamedFields = (page: Page) => page.locator('input:not([type=hidden]), select, textarea').evaluateAll(
  (fields) => (fields as HTMLInputElement[])
    .filter((field) => !field.labels?.length && !field.getAttribute('aria-label') && !field.getAttribute('aria-labelledby'))
    .map((field) => field.outerHTML.slice(0, 120)),
);

test('the registration fields are labelled', async ({ page }) => {
  await page.goto('/register');
  await expect(page.getByLabel('Name')).toBeVisible();
  expect(await unnamedFields(page)).toEqual([]);
});

test('the admin forms are labelled', async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem('tarawing_admin_session', 'preview-admin-token'));
  const admin = { id: 'adm_preview', username: 'preview-admin', role: 'super', permissions: [], isSuper: true };
  await page.route('**/api/admin/me', (route) => route.fulfill(json(admin)));
  await page.route(/\/api\/admin\/users(?:\?.*)?$/, (route) => route.fulfill(json({
    items: [{ id: 'usr_1', name: 'Ada', email: 'ada@example.test', role: 'normal', lastActive: null }],
    nextCursor: null,
  })));
  await page.route('**/api/admin/admins', (route) => route.fulfill(json([])));
  await page.route('**/api/admin/articles', (route) => route.fulfill(json([])));
  await page.route('**/api/admin/faq', (route) => route.fulfill(json([])));
  await page.route('**/api/admin/settings', (route) => route.fulfill(json({
    siteName: 'Tarawing', tagline: 'T', supportEmail: 'a@b.test', donationEnabled: false, donationMessage: '',
    pricing: {}, aiMechanism: { autoGenerateOnPayment: false, endpoints: [] }, paymentMethods: [],
    smtp: { enabled: false, host: '', port: 587, secure: false, username: '', fromName: 'T', fromEmail: '', replyTo: '', publicSiteUrl: 'http://localhost:3300' },
    emailTemplates: [], pdfTemplates: [], freeformTemplates: [],
  })));

  for (const [path, ready] of [
    ['/admin/users', 'ada@example.test'], ['/admin/admins', 'Permission domains'],
    ['/admin/content', 'Slug'], ['/admin/settings', 'Donation message'],
  ]) {
    await page.goto(path);
    await expect(page.getByText(ready).first()).toBeVisible();
    expect(await unnamedFields(page), path).toEqual([]);
  }

  // The FAQ form is behind the second tab.
  await page.goto('/admin/content');
  await page.getByRole('button', { name: 'FAQ', exact: true }).click();
  await expect(page.getByText('Sort order')).toBeVisible();
  expect(await unnamedFields(page), 'FAQ').toEqual([]);
});

test('the four main chart points share one row on a desktop screen', async ({ page }) => {
  await page.route('**/api/readings', (route) => route.fulfill(json({ id: 'rd_chart', resultBasic: charts.full }, 201)));
  await page.route('**/api/readings/rd_chart', (route) => route.fulfill(json('Not needed here.', 503)));
  await page.goto('/astrology');
  await page.getByLabel('Birth date').fill('1992-04-18');
  await page.getByRole('button', { name: 'Cast my chart' }).click();

  const points = page.locator('.placements > .placement');
  await expect(points).toHaveCount(4);
  const tops = await points.evaluateAll((items) => items.map((item) => Math.round(item.getBoundingClientRect().top)));
  expect(new Set(tops).size).toBe(1);
});

test('the terms say what a renewal costs and when written work is ready', async ({ page }) => {
  await page.goto('/terms');
  await expect(page.getByText(/renews itself at the end of each period at the price you subscribed at/)).toBeVisible();
  await expect(page.getByText(/ready within three days of your payment being confirmed/)).toBeVisible();
});
