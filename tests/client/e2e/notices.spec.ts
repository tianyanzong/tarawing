import { expect, test, type Page, type Route } from '@playwright/test';

const USER = { id: 'usr_bell', name: 'Reader', email: 'reader@tarawing.app', role: 'normal', createdAt: '2026-12-01T00:00:00.000Z' };
const ADMIN = { id: 'adm_bell', username: 'preview-admin', role: 'admin', permissions: ['settings'], isSuper: false };
const json = (route: Route, data: unknown, status = 200) => route.fulfill({
  status, contentType: 'application/json', body: JSON.stringify(status < 400 ? { data } : data),
});

const notice = (id: string, title: string | null, message: string, link: string | null, day: number, isRead = false) => ({
  id, userId: USER.id, type: 'report', title, message, link, isRead, createdAt: `2026-12-${String(day).padStart(2, '0')}T00:00:00.000Z`,
});
const NOTICES = () => [
  notice('ntf_report', 'Your personal reading is ready', 'A reader has answered your personal reading.', '/readings/rd_person#deep-insights', 20),
  notice('ntf_answer', 'Your question is answered', 'Your question has been answered.', '/dashboard?tab=questions#question-cns_9', 19),
  notice('ntf_old', null, 'An older message without a page.', null, 18),
  notice('ntf_seen', 'Payment verified', 'Your payment was verified.', '/membership', 17, true),
];

/** Signed in, with a stand-in that remembers what was read. */
async function withNotices(page: Page, rows = NOTICES()) {
  const calls: { path: string; body: unknown }[] = [];
  await page.addInitScript(() => window.localStorage.setItem('tarawing_user_session', 'preview-user-token'));
  await page.route('**/api/auth/me', (route) => json(route, USER));
  await page.route('**/api/settings', (route) => json(route, { consultationsEnabled: true }));
  await page.route('**/api/notifications', (route) => json(route, rows));
  await page.route('**/api/notifications/unread-count', (route) => json(route, { count: rows.filter((row) => !row.isRead).length }));
  await page.route(/\/api\/notifications\/(.+\/read|read-all)$/, (route) => {
    const path = new URL(route.request().url()).pathname;
    calls.push({ path, body: route.request().postDataJSON() });
    for (const row of rows) if (path.endsWith('read-all') || path.includes(`/${row.id}/`)) row.isRead = true;
    return json(route, { ok: true });
  });
  return calls;
}
const bell = (page: Page) => page.getByRole('button', { name: /^Notifications/ });
const panel = (page: Page) => page.getByRole('region', { name: 'Notifications' });

test('nobody signed in sees no bell', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Sign in' }).first()).toBeVisible();
  await expect(bell(page)).toHaveCount(0);
});

test('the bell counts what is unread and leads to the reading a person has answered', async ({ page }) => {
  const calls = await withNotices(page);
  await page.route('**/api/readings/rd_person', (route) => json(route, {
    id: 'rd_person', type: 'personal_reading', category: 'personal', question: 'What now?', status: 'new',
    createdAt: '2026-12-01T00:00:00.000Z', owned: true, mine: true, resultBasic: { deck: 'tarot', cards: [] },
    simpleReport: `Your request.${'\n\nMore of it.'.repeat(60)}`, detailedUnlocked: false, detailedReport: null, pricing: { deepInsightsCents: 8900 },
    deepInsights: { ordered: true, paid: true, ready: true, pending: false, submitted: false, report: 'The answer of a reader.', orderStatus: 'paid' },
  }));
  await page.goto('/');
  await expect(bell(page)).toHaveAccessibleName('Notifications, 3 unread');
  await bell(page).click();
  await expect(panel(page).getByRole('listitem')).toHaveCount(4);
  await panel(page).getByRole('link', { name: /personal reading is ready/ }).click();

  await expect(page).toHaveURL(/\/readings\/rd_person#deep-insights$/);
  await expect(panel(page)).toHaveCount(0);
  await expect(page.getByText('The answer of a reader.')).toBeInViewport();
  await expect(bell(page)).toHaveAccessibleName('Notifications, 2 unread');
  expect(calls.map((call) => call.path)).toEqual(['/api/notifications/ntf_report/read']);
});

test('an answered consultation opens at its question, also from the dashboard itself', async ({ page }) => {
  await withNotices(page);
  await page.route(/\/api\/readings(\?.*)?$/, (route) => json(route, { items: [], nextCursor: null }));
  let answered = false;
  await page.route('**/api/consultations', (route) => json(route, Array.from({ length: 12 }, (_, index) => ({
    id: `cns_${index}`, question: `Question ${index}?`, adminReply: answered && index === 9 ? 'A person wrote this.' : null, status: 'open',
    createdAt: '2026-12-02T00:00:00.000Z',
  }))));
  await page.goto('/dashboard');
  await expect(page.getByRole('button', { name: 'Questions' })).toBeVisible();
  answered = true;
  await bell(page).click();
  await panel(page).getByRole('link', { name: /Your question is answered/ }).click();
  await expect(page.getByText('A person wrote this.')).toBeInViewport();
  await expect(bell(page)).toHaveAccessibleName('Notifications, 2 unread');
});

test('messages can be marked as read one by one or all together, up to the newest one shown', async ({ page }) => {
  const calls = await withNotices(page);
  await page.goto('/faq');
  await bell(page).click();
  await panel(page).getByRole('button', { name: 'Mark as read', exact: true }).click();
  await expect(bell(page)).toHaveAccessibleName('Notifications, 2 unread');
  await panel(page).getByRole('button', { name: 'Mark all as read' }).click();
  await expect(bell(page)).toHaveAccessibleName('Notifications');
  await expect(panel(page).getByRole('listitem')).toHaveCount(4);
  expect(calls).toEqual([
    { path: '/api/notifications/ntf_old/read', body: null },
    { path: '/api/notifications/read-all', body: { until: '2026-12-20T00:00:00.000Z' } },
  ]);
  await page.keyboard.press('Escape');
  await expect(panel(page)).toHaveCount(0);
  await expect(bell(page)).toBeFocused();
});

test('the list says when it is empty or could not be loaded', async ({ page }) => {
  await withNotices(page, []);
  await page.goto('/faq');
  await bell(page).click();
  await expect(panel(page).getByText(/^Nothing yet\./)).toBeVisible();
  await bell(page).click();
  await page.route('**/api/notifications', (route) => json(route, { error: 'Not just now.' }, 500));
  await bell(page).click();
  await expect(panel(page).getByText('Not just now.')).toBeVisible();
});

test('on a phone the bell stands beside the menu button and its list fits the screen', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await withNotices(page);
  await page.goto('/faq');
  await expect(bell(page)).toBeInViewport();
  const [bellBox, menuBox] = [(await bell(page).boundingBox())!, (await page.getByRole('button', { name: 'Menu', exact: true }).boundingBox())!];
  expect(Math.abs(bellBox.y - menuBox.y)).toBeLessThan(8);
  await bell(page).click();
  const box = (await panel(page).boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(375);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test('the bell stays on the bar, inside the page, at every width', async ({ page }) => {
  await withNotices(page);
  for (const width of [1280, 1161, 1160, 981, 980, 861, 860, 761, 760, 375]) {
    await page.setViewportSize({ width, height: 700 });
    await page.goto('/faq');
    // The last link to arrive; on a phone it waits in the closed menu.
    await expect(page.locator('.nav-links a[href="/consult"]')).toHaveCount(1);
    const [box, logo] = [(await bell(page).boundingBox())!, (await page.locator('.brand').boundingBox())!];
    expect(box.x + box.width, `bell at ${width}`).toBeLessThanOrEqual(width - 12);
    expect(Math.abs((box.y + box.height / 2) - (logo.y + logo.height / 2)), `bell beside the logo at ${width}`).toBeLessThan(12);
    expect(logo.x, `logo at ${width}`).toBeGreaterThanOrEqual(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `page at ${width}`).toBeLessThanOrEqual(width);
  }
});

test('an admin with the settings permission words a notification and goes back to the built-in text', async ({ page }) => {
  const saved: any[] = [];
  let settings: any = {
    version: 7, siteName: 'Tarawing', tagline: '', donationEnabled: false, donationMessage: '', supportEmail: 'a@example.test',
    requireEmailVerification: false, pricing: {}, aiMechanism: { autoGenerateOnPayment: true, endpoints: [] }, paymentMethods: [],
    smtp: { enabled: false, host: '', port: 587, secure: false, username: '', fromName: 'T', fromEmail: '', replyTo: '', publicSiteUrl: 'http://localhost:3300' },
    emailTemplates: [], pdfTemplates: [], freeformTemplates: [], notificationTemplates: [],
  };
  await page.addInitScript(() => window.localStorage.setItem('tarawing_admin_session', 'preview-admin-token'));
  await page.route('**/api/admin/me', (route) => json(route, ADMIN));
  await page.route('**/api/admin/notification-texts', (route) => json(route, [
    { kind: 'report_ready', label: 'Report ready', title: 'Your report is ready', message: 'Your {{report}} is ready.', placeholders: [{ name: 'report', meaning: 'which report' }] },
    { kind: 'trial_ended', label: 'Trial ended', title: 'Your trial has ended', message: 'It is over.', placeholders: [] },
  ]));
  await page.route('**/api/admin/settings', (route) => {
    if (route.request().method() !== 'PUT') return json(route, settings);
    saved.push(route.request().postDataJSON());
    settings = { ...settings, ...saved.at(-1), version: settings.version + 1 };
    return json(route, { settings });
  });
  await page.goto('/admin/settings');
  await page.getByRole('button', { name: 'Templates', exact: true }).click();
  await page.getByRole('button', { name: 'Notification templates' }).click();
  const row = page.locator('details').filter({ hasText: 'Report ready' });
  await row.locator('summary').click();
  await expect(row.getByText('{{report}} (which report)')).toBeVisible();
  await row.getByLabel('Title').fill('Come and read');
  await expect(row.locator('summary')).toContainText('changed');
  await page.getByRole('button', { name: /^Save/ }).click();
  await expect.poll(() => saved.length).toBe(1);
  expect(saved[0]).toEqual({
    version: 7,
    notificationTemplates: [{ kind: 'report_ready', title: 'Come and read', message: 'Your {{report}} is ready.', updatedAt: expect.any(String) }],
  });
  await row.getByRole('button', { name: 'Use the built-in text' }).click();
  await expect(row.getByLabel('Title')).toHaveValue('Your report is ready');
  await page.getByRole('button', { name: /^Save/ }).click();
  await expect.poll(() => saved.length).toBe(2);
  expect(saved[1]).toEqual({ version: 8, notificationTemplates: [] });
});
