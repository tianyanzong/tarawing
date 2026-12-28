import { expect, test, type Page, type Route } from '@playwright/test';

const ADMIN = { id: 'adm_o', username: 'preview-admin', role: 'super', permissions: [], isSuper: true };
const USER = { id: 'usr_o', name: 'Reader', email: 'reader@tarawing.app', role: 'normal', createdAt: '2026-11-29T00:00:00.000Z' };

const json = (route: Route, data: unknown, status = 200) => route.fulfill({
  status, contentType: 'application/json', body: JSON.stringify(status < 400 ? { data } : data),
});

const PERIOD = { users: 1, readings: 2, paidOrders: 1, revenueCents: 1000 };
const TREND = Array.from({ length: 30 }, (_, i) => ({
  day: new Date(Date.UTC(2026, 10, 24 + i)).toISOString().slice(0, 10),
  users: i % 3, readings: i, paidOrders: i % 4, revenueCents: (i % 4) * 500,
}));

function stats(alerts: unknown) {
  return {
    totalUsers: 40, totalReadings: 120, paidOrders: 9, revenueCents: 91000, readingsByType: [],
    waiting: { awaitingVerification: 0, oldestSubmittedAt: null, awaitingReport: 0, draftsToReview: 0 },
    periods: { last24Hours: PERIOD, last7Days: PERIOD, last30Days: PERIOD },
    members: { advanced: 0, vip: 0, activeTrials: 0 },
    alerts, trend: TREND,
  };
}

async function adminSignedIn(page: Page) {
  await page.addInitScript(() => window.localStorage.setItem('tarawing_admin_session', 'preview-admin-token'));
  await page.route('**/api/admin/me', (route) => json(route, ADMIN));
  await page.route('**/api/admin/setup', (route) => json(route, { error: 'Forbidden' }, 403));
}

test('the overview shows failures and overdue consultations, and 30 days of bars', async ({ page }) => {
  await adminSignedIn(page);
  await page.route('**/api/admin/stats', (route) => json(route, stats(
    { aiFailures: 2, emailFailures: 0, paymentProblems: 3, consultationsOverdue: 1, overdueHours: 48, reportsOverdue: 1, reportsDueSoon: 2,
      requests: 900, serverErrors: 4, slowRequests: 3, slowNotable: false },
  )));
  await page.goto('/admin');
  const alerts = page.getByRole('region', { name: 'Alerts' });
  await expect(alerts.getByRole('link', { name: /Reports and answers due.*3.*1 overdue, 2 due within 24 hours/ })).toHaveAttribute('href', '/admin/deep-insights');
  await expect(alerts.getByRole('link', { name: /AI reports failed.*2.*Last 7 days/ })).toHaveAttribute('href', '/admin/monitor');
  await expect(alerts.getByRole('link', { name: /Emails not sent.*0.*All clear/ })).toBeVisible();
  await expect(alerts.getByRole('link', { name: /Payments to check.*3.*Last 7 days/ })).toHaveAttribute('href', '/admin/monitor');
  await expect(alerts.getByRole('link', { name: /Consultations overdue.*1.*48 hours/ })).toHaveAttribute('href', '/admin/consultations');
  await expect(alerts.getByRole('link', { name: /Server errors.*4.*Of 900 requests in 24 hours/ })).toHaveAttribute('data-alert', 'on');
  await expect(alerts.getByRole('link', { name: /Slow requests.*3.*Of 900 requests/ })).toHaveAttribute('data-alert', 'off');
  const trend = page.getByRole('region', { name: 'Last 30 days' });
  await expect(trend.getByRole('img', { name: 'Revenue per day, last 30 days' })).toBeVisible();
  await expect(trend.locator('[data-trend="revenueCents"] rect')).toHaveCount(30);
  await expect(trend.locator('[data-trend="paidOrders"] .stat-value')).toHaveText(String(TREND.reduce((n, d) => n + d.paidOrders, 0)));
});

test('the monitor shows how the server answers, and where it fails', async ({ page }) => {
  await adminSignedIn(page);
  await page.route('**/api/admin/monitor?*', (route) => json(route, { items: [], eventTypes: [] }));
  await page.route('**/api/admin/request-stats?*', (route) => {
    const days = Number(new URL(route.request().url()).searchParams.get('days'));
    return json(route, days === 1
      ? { days, slowMs: 2000, total: { requests: 200, errors: 5, slow: 1 }, routes: [
        { route: 'POST /api/readings', requests: 40, errors: 5, slow: 1, averageMs: 310, slowestMs: 4200 },
      ] }
      : { days, slowMs: 2000, total: { requests: 0, errors: 0, slow: 0 }, routes: [] });
  });
  await page.goto('/admin/monitor');
  const requests = page.getByRole('region', { name: 'Requests' });
  await expect(requests).toContainText('2.5% of requests');
  await expect(requests.locator('tbody tr')).toHaveText('POST /api/readings40510.31 s4.2 s');
  await requests.getByLabel('Period').selectOption('7');
  await expect(requests).toContainText('No errors and nothing slow.');
});

test('staff search the readings, and more of them come from the same search', async ({ page }) => {
  const asked: string[] = [];
  const row = (id: string, question: string | null) => ({ id, userId: null, userEmail: null, type: 'tarot', question, status: 'new', createdAt: '2026-12-20T09:00:00.000Z' });
  await adminSignedIn(page);
  await page.route('**/api/admin/readings?*', (route) => {
    const query = new URL(route.request().url()).searchParams;
    asked.push(query.toString());
    if (query.get('type')) return json(route, { items: [], nextCursor: null });
    if (query.get('cursor')) return json(route, { items: [row('rd_3', 'A later move')], nextCursor: null });
    if (query.get('q')) return json(route, { items: [row('rd_2', 'Shall I move?')], nextCursor: 'next' });
    return json(route, { items: [row('rd_1', null)], nextCursor: null });
  });
  await page.goto('/admin/readings');
  const rows = page.locator('tbody tr');
  await expect(rows).toContainText('Anonymous');
  const field = page.getByLabel('Search readings');
  await field.fill(' move ');
  await field.press('Enter');
  await expect(rows).toContainText('Shall I move?');
  await field.fill('something else');
  await page.getByRole('button', { name: 'Load more readings' }).click();
  await expect(rows).toHaveCount(2);
  await field.fill('move');
  await page.getByLabel('Type', { exact: true }).selectOption('tarot');
  await expect(page.getByText('No readings match this search.')).toBeVisible();
  expect(asked).toEqual(['', 'q=move', 'q=move&cursor=next', 'q=move&type=tarot']);
});

test('the Deep Insights queue says when each report is due', async ({ page }) => {
  const row = (type: string, extra: object) => ({
    orderId: `ord_${type}`, productCode: 'deep_insights_tarot', amountCents: 2900, paidAt: '2026-12-20T10:00:00.000Z', readingId: `rd_${type}`,
    type, question: null, readingCreatedAt: '2026-12-20T09:00:00.000Z', category: 'tarot', userEmail: 'reader@tarawing.app',
    hasDraft: false, followUp: false, refundRequested: false, dueAt: '2026-12-23T10:00:00.000Z', dueStatus: 'later', ...extra,
  });
  await adminSignedIn(page);
  await page.route('**/api/admin/deep-insights-queue', (route) => json(route, [
    row('personal_reading', { dueStatus: 'overdue' }),
    row('single_card', { dueStatus: 'soon' }),
    row('three_card', {}),
    row('natal_chart', { followUp: true, dueStatus: 'overdue' }),
    row('lenormand', { refundRequested: true }),
  ]));
  await page.goto('/admin/deep-insights');
  const rows = page.locator('tbody tr');
  await expect(rows).toHaveCount(5);
  await expect(rows.nth(0)).toContainText('Overdue');
  await expect(rows.nth(1)).toContainText('Due soon');
  await expect(rows.nth(2)).toContainText('2026');
  await expect(rows.nth(2)).not.toContainText(/Overdue|Due soon/);
  await expect(rows.nth(3)).toContainText(/Follow-up to answer.*Overdue/);
  await expect(rows.nth(4)).toContainText('Refund requested');
});

test('the overview fits a phone with the alerts and charts', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await adminSignedIn(page);
  await page.route('**/api/admin/stats', (route) => json(route, stats(
    { aiFailures: 0, emailFailures: 0, paymentProblems: 0, consultationsOverdue: 0, overdueHours: 48, reportsOverdue: 0, reportsDueSoon: 0,
      requests: 0, serverErrors: 0, slowRequests: 0, slowNotable: false },
  )));
  await page.goto('/admin');
  await expect(page.getByRole('region', { name: 'Last 30 days' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('a paid order says whether it fits the 7-day unused refund rule', async ({ page }) => {
  await adminSignedIn(page);
  const order = (id: string, refundHint: unknown) => ({
    id, userId: 'usr_1', userEmail: 'a@example.test', productCode: 'detail_tarot', amountCents: 299, currency: 'USD',
    status: 'paid', paidAt: '2026-12-22T00:00:00.000Z', createdAt: '2026-12-22T00:00:00.000Z', readingId: 'rd_1', refundHint,
  });
  await page.route('**/api/admin/orders**', (route) => json(route, {
    nextCursor: null,
    items: [
      order('ord_aaaaaaaaaaaa0001', { status: 'yes', reason: 'Within 7 days and nothing used yet.' }),
      order('ord_aaaaaaaaaaaa0002', { status: 'no', reason: 'Paid more than 7 days ago.' }),
      order('ord_aaaaaaaaaaaa0003', { status: 'check', reason: 'We cannot tell whether it was used. Check it by hand.' }),
    ],
  }));
  await page.goto('/admin/orders');
  await expect(page.locator('[data-refund-hint="yes"]')).toContainText('Fits refund rule');
  await expect(page.locator('[data-refund-hint="yes"]')).toContainText('nothing used yet');
  await expect(page.locator('[data-refund-hint="no"]')).toContainText('Outside refund rule');
  await expect(page.locator('[data-refund-hint="check"]')).toContainText('Check by hand');
});

async function dashboardWith(page: Page, membership: unknown) {
  await page.route('**/api/**', (route) => json(route, []));
  await page.route('**/api/auth/me', (route) => json(route, USER));
  await page.route('**/api/membership', (route) => json(route, membership));
  await page.addInitScript(() => window.localStorage.setItem('tarawing_user_session', 'preview-user-token'));
  await page.goto('/dashboard');
}

const PLANS = { advanced: { monthlyCents: 899, yearlyCents: 8900 }, vip: { monthlyCents: 1499, yearlyCents: 14900 } };
const membership = (over: Record<string, unknown>) => ({
  level: 'advanced', source: 'purchase', trialUsed: true, trialDays: 7, trialLevel: 'advanced', plans: PLANS,
  periods: [], autoRenews: false, trialDaysLeft: null, ...over,
});
const inDays = (days: number) => new Date(Date.now() + days * 86400000).toISOString();

test('a membership ending within 7 days offers a Renew button', async ({ page }) => {
  await dashboardWith(page, membership({ endsAt: inDays(3) }));
  const prompt = page.getByTestId('renewal-prompt');
  await expect(prompt).toContainText('Your membership ends in 3 days.');
  await expect(prompt.getByRole('link', { name: 'Renew' })).toHaveAttribute('href', '/membership');
});

test('a card subscription or a far-off end date is not asked to renew', async ({ page }) => {
  await dashboardWith(page, membership({ endsAt: inDays(3), autoRenews: true }));
  await expect(page.getByText(/Membership:/)).toBeVisible();
  await expect(page.getByTestId('renewal-prompt')).toHaveCount(0);
});

test('a trial about to end is offered a plan', async ({ page }) => {
  await dashboardWith(page, membership({ source: 'trial', trialUsed: true, endsAt: inDays(1.5), trialDaysLeft: 2 }));
  await expect(page.getByTestId('renewal-prompt').getByRole('link', { name: 'Choose a plan' })).toBeVisible();
});
