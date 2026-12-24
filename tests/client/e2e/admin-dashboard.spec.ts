import { expect, test, type Page, type Route } from '@playwright/test';

const ADMIN = { id: 'adm_d', username: 'preview-admin', role: 'super', permissions: [], isSuper: true };

const json = (route: Route, data: unknown, status = 200) => route.fulfill({
  status, contentType: 'application/json', body: JSON.stringify(status < 400 ? { data } : data),
});

const PERIOD = (n: number) => ({ users: n, readings: n * 2, paidOrders: n, revenueCents: n * 1000 });
const STATS = {
  totalUsers: 40,
  totalReadings: 120,
  paidOrders: 9,
  revenueCents: 91000,
  readingsByType: [{ type: 'single_card', c: 70 }],
  waiting: {
    awaitingVerification: 2, oldestSubmittedAt: '2026-12-20T00:00:00.000Z', awaitingReport: 1, draftsToReview: 0,
    consultationsToAnswer: 3, oldestConsultationAt: '2026-12-19T00:00:00.000Z',
  },
  periods: { last24Hours: PERIOD(1), last7Days: PERIOD(3), last30Days: PERIOD(7) },
  members: { advanced: 4, vip: 2, activeTrials: 5 },
};
const SETUP = {
  paymentMethods: 0, email: false, aiProviders: 1, stripe: { ready: false, mode: 'test' }, consultationsOpen: true,
};

async function adminSignedIn(page: Page, setup: unknown = SETUP) {
  await page.addInitScript(() => window.localStorage.setItem('tarawing_admin_session', 'preview-admin-token'));
  await page.route('**/api/admin/me', (route) => json(route, ADMIN));
  await page.route('**/api/admin/stats', (route) => json(route, STATS));
  await page.route('**/api/admin/setup', (route) => (setup
    ? json(route, setup)
    : json(route, { error: 'Forbidden' }, 403)));
}

test('an admin who does not handle orders sees the counts and no revenue', async ({ page }) => {
  const count = (n: number) => ({ users: n, readings: n * 2, paidOrders: n });
  const { revenueCents: _revenue, ...rest } = STATS;
  await adminSignedIn(page, null);
  await page.route('**/api/admin/stats', (route) => json(route, {
    ...rest, periods: { last24Hours: count(1), last7Days: count(3), last30Days: count(7) },
    trend: [{ day: '2026-12-23', users: 1, readings: 2, paidOrders: 1 }, { day: '2026-12-24', users: 1, readings: 2, paidOrders: 0 }],
  }));
  await page.goto('/admin');
  await expect(page.getByRole('region', { name: 'Recent activity' }).getByRole('row', { name: /Last 7 days.*3.*6.*3/ })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Last 30 days' }).getByText('Paid orders')).toBeVisible();
  await expect(page.getByText('Revenue')).toHaveCount(0);
  await expect(page.getByText(/\$|NaN|undefined/)).toHaveCount(0);
});

test('the overview lists consultations as waiting and counts each period', async ({ page }) => {
  await adminSignedIn(page);
  await page.goto('/admin');
  await expect(page.getByRole('link', { name: /Consultations to answer.*3/ })).toBeVisible();
  const recent = page.getByRole('region', { name: 'Recent activity' });
  await expect(recent.getByRole('row', { name: /Last 24 hours.*1.*2.*1.*\$10\.00/ })).toBeVisible();
  await expect(recent.getByRole('row', { name: /Last 30 days.*7.*14.*7.*\$70\.00/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Trials running.*5/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /VIP members.*2/ })).toHaveAttribute('href', '/admin/membership');
});

test('the checklist says what is not set, and links to where it is set', async ({ page }) => {
  await adminSignedIn(page);
  await page.goto('/admin');
  const list = page.getByRole('region', { name: 'Set-up checklist' });
  await expect(list.getByText('3 still to set before taking money.')).toBeVisible();
  await expect(list.getByRole('link', { name: /Payment methods.*Not set/ })).toBeVisible();
  await expect(list.getByRole('link', { name: /Card payments \(Stripe\).*Not set/ })).toHaveAttribute('href', '/admin/stripe');
  await expect(list.getByRole('link', { name: /AI provider.*Ready/ })).toBeVisible();
  await expect(list.getByRole('link', { name: /Consultations.*Ready/ })).toBeVisible();
});

test('an admin without the settings permission sees no checklist', async ({ page }) => {
  await adminSignedIn(page, null);
  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Recent activity' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Set-up checklist' })).toHaveCount(0);
});

test('the overview fits a phone screen', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await adminSignedIn(page);
  await page.goto('/admin');
  await expect(page.getByRole('region', { name: 'Set-up checklist' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
