import { expect, test, type Page, type Route } from '@playwright/test';

const SUPER = { id: 'adm_msg', username: 'preview-admin', role: 'super', permissions: [], isSuper: true };
const HELPER = { ...SUPER, role: 'admin', permissions: ['users'], isSuper: false };
const CUSTOMER = {
  id: 'usr_msg', name: 'Mia Moon', email: 'mia@example.test', role: 'normal', lastActive: null, createdAt: '2026-12-01T00:00:00.000Z',
  membershipLevel: 'normal', membershipEndsAt: null,
};
const json = (route: Route, data: unknown, status = 200) => route.fulfill({
  status, contentType: 'application/json', body: JSON.stringify(status < 400 ? { data } : data),
});
const PAGES = [{ key: 'none', label: 'No page' }, { key: 'coupons', label: 'Their coupons' }];
const sentMessage = (over: object) => ({
  id: 'msg_1', audience: 'all', userId: null, userEmail: null, title: 'Closed on Monday', message: 'Back on Tuesday.', link: null,
  sentBy: 'preview-admin', sentAt: '2026-12-28T00:00:00.000Z', recipients: 120, readCount: 45, withdrawnAt: null, ...over,
});

async function asAdmin(page: Page, answers: { send?: (route: Route) => Promise<void>; admin?: object } = {}) {
  const posts: { path: string; body: any }[] = [];
  let list = [sentMessage({}), sentMessage({ id: 'msg_0', audience: 'one', userId: CUSTOMER.id, userEmail: CUSTOMER.email, title: 'About your chart', recipients: 1, readCount: 1 })];
  await page.addInitScript(() => window.localStorage.setItem('tarawing_admin_session', 'preview-admin-token'));
  await page.route('**/api/admin/me', (route) => json(route, answers.admin ?? SUPER));
  await page.route('**/api/admin/users?*', (route) => json(route, { items: [CUSTOMER], nextCursor: null }));
  const send = (route: Route, over: object) => {
    const body = route.request().postDataJSON();
    posts.push({ path: new URL(route.request().url()).pathname, body });
    if (answers.send) return answers.send(route);
    const message = sentMessage({ id: `msg_${posts.length + 1}`, title: body.title, message: body.message, readCount: 0, ...over });
    list = [message, ...list];
    return json(route, message, 201);
  };
  await page.route('**/api/admin/messages', (route) => (route.request().method() === 'POST'
    ? send(route, {}) : json(route, { messages: list, customers: 120, pages: PAGES })));
  await page.route('**/api/admin/users/usr_msg/message', (route) => send(route, { audience: 'one', userId: CUSTOMER.id, userEmail: CUSTOMER.email, recipients: 1 }));
  await page.route('**/api/admin/messages/*', (route) => {
    const id = new URL(route.request().url()).pathname.split('/').at(-1);
    list = list.map((message) => (message.id === id ? { ...message, withdrawnAt: '2026-12-29T00:00:00.000Z' } : message));
    return json(route, list.find((message) => message.id === id));
  });
  return posts;
}

async function fill(page: Page) {
  await page.getByLabel('Title').fill('New Year');
  await page.getByLabel('Message', { exact: true }).fill('A coupon for you.');
  await page.getByLabel('Opens').selectOption('coupons');
}

test('an admin writes to all customers, after being told how many', async ({ page }) => {
  const posts = await asAdmin(page);
  await page.goto('/admin/messages');
  await expect(page.getByRole('row', { name: /Closed on Monday/ })).toContainText('45 of 120');
  await fill(page);
  let asked = '';
  page.once('dialog', (dialog) => { asked = dialog.message(); void dialog.dismiss(); });
  await page.getByRole('button', { name: 'Send to all customers' }).click();
  expect(asked).toContain('120');
  expect(posts).toHaveLength(0);

  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Send to all customers' }).click();
  await expect(page.getByRole('row', { name: /New Year/ })).toContainText('0 of 120');
  expect(posts).toHaveLength(1);
  expect(posts[0].body).toEqual({ requestId: expect.stringMatching(/^[0-9a-f-]{36}$/), title: 'New Year', message: 'A coupon for you.', page: 'coupons' });
  await expect(page.getByLabel('Title')).toHaveValue('');
});

test('sending again after no answer keeps the number, so nobody gets it twice', async ({ page }) => {
  let calls = 0;
  const posts = await asAdmin(page, { send: (route) => (++calls === 1 ? route.abort() : json(route, sentMessage({ title: 'New Year' }), 201)) });
  await page.goto('/admin/messages');
  await fill(page);
  page.on('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Send to all customers' }).click();
  await expect(page.locator('.form-error')).toBeVisible();
  await expect(page.getByLabel('Title')).toHaveValue('New Year');
  await page.getByRole('button', { name: 'Send to all customers' }).click();
  await expect(page.getByLabel('Title')).toHaveValue('');
  expect(posts).toHaveLength(2);
  expect(posts[1].body.requestId).toBe(posts[0].body.requestId);
});

test('a message is withdrawn from everybody', async ({ page }) => {
  await asAdmin(page);
  await page.goto('/admin/messages');
  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('row', { name: /Closed on Monday/ }).getByRole('button', { name: 'Withdraw' }).click();
  await expect(page.getByRole('row', { name: /Closed on Monday/ })).toContainText('Withdrawn');
  await expect(page.getByRole('button', { name: 'Withdraw' })).toHaveCount(1);
});

test('an admin writes to one customer from the list of users', async ({ page }) => {
  const posts = await asAdmin(page, { admin: HELPER });
  await page.goto('/admin/users');
  await page.getByRole('button', { name: 'Message', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Mia Moon' });
  await fill(page);
  await dialog.getByRole('button', { name: 'Send message' }).click();
  await expect(dialog.getByText('Mia Moon will find it under the bell.')).toBeVisible();
  expect(posts.map((post) => post.path)).toEqual(['/api/admin/users/usr_msg/message']);
});

test('another admin sees the list, but writes to everybody no more than takes it back', async ({ page }) => {
  await asAdmin(page, { admin: HELPER });
  await page.goto('/admin/messages');
  await expect(page.getByText('Only a super admin can write to all customers.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Send to all customers' })).toHaveCount(0);
  await expect(page.getByRole('row', { name: /Closed on Monday/ }).getByRole('button')).toHaveCount(0);
  await expect(page.getByRole('row', { name: /About your chart/ }).getByRole('button', { name: 'Withdraw' })).toBeVisible();
});

test('the messages page fits a phone', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 700 });
  await asAdmin(page);
  await page.goto('/admin/messages');
  await expect(page.getByRole('button', { name: 'Withdraw' }).first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
