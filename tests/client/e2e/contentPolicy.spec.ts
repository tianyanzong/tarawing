import { expect, test, type Page, type Route } from '@playwright/test';

const ADMIN = { id: 'adm_csp', username: 'preview-admin', role: 'super', permissions: [], isSuper: true };
const answer = (route: Route, status: number, body: unknown) => route.fulfill({
  status, contentType: 'application/json', body: JSON.stringify(body),
});

/** What the browser refused because of the content policy. */
function watchPolicy(page: Page) {
  const refused: string[] = [];
  page.on('console', (message) => { if (/content security policy/i.test(message.text())) refused.push(message.text()); });
  return refused;
}

async function visit(page: Page, paths: string[]) {
  const refused = watchPolicy(page);
  for (const path of paths) {
    await page.goto(path);
    await expect(page.locator('body')).not.toBeEmpty();
    // React took over, so the page's own scripts ran.
    await expect.poll(() => page.evaluate(() => Object.keys(document.body).some((key) => key.startsWith('__react')))).toBe(true);
  }
  expect(refused).toEqual([]);
}

test('the policy names the scripts of this one answer', async ({ request }) => {
  const policyOf = async (path: string) => (await request.get(path)).headers()['content-security-policy'];
  const [first, second] = [await policyOf('/'), await policyOf('/')];
  const nonce = (policy: string) => /script-src [^;]*'nonce-([^']+)'/.exec(policy)?.[1];
  expect(nonce(first)).toBeTruthy();
  expect(nonce(first)).not.toBe(nonce(second));
  expect(first).not.toMatch(/script-src[^;]*unsafe/);
  expect(first).toContain("default-src 'self'");
  expect(first).toContain("frame-ancestors 'none'");
});

test('every public page runs under the policy', async ({ page }) => {
  await visit(page, [
    '/', '/tarot', '/spreads', '/astrology', '/ask', '/library', '/library/the-fool', '/faq', '/membership', '/consult',
    '/privacy', '/terms', '/login', '/register', '/forgot-password', '/reset-password?token=x', '/nowhere-at-all',
  ]);
});

test('every admin page runs under the policy', async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem('tarawing_admin_session', 'preview'));
  await page.route('**/api/admin/**', (route) => (route.request().url().endsWith('/api/admin/me')
    ? answer(route, 200, { data: ADMIN }) : answer(route, 500, { error: 'Not part of this test.' })));
  await visit(page, [
    '', '/users', '/messages', '/orders', '/readings', '/deep-insights', '/consultations', '/content', '/membership', '/promotions', '/settings',
    '/visitors', '/ai-usage', '/monitor', '/stripe', '/admins', '/account',
  ].map((path) => `/admin${path}`));
});

// Markup is how a stranger's text would get in; scripts the site itself adds are trusted ('strict-dynamic').
test('a script in markup written into the page does not run', async ({ page }) => {
  await page.goto('/');
  const refused = await page.evaluate(async () => {
    const kinds: string[] = [];
    document.addEventListener('securitypolicyviolation', (event) => kinds.push(event.effectiveDirective));
    const holder = document.createElement('div');
    holder.innerHTML = '<img src="/no-such-image" onerror="window.__ran = true">';
    document.body.append(holder);
    const giveUp = Date.now() + 5000;
    while (kinds.length < 1 && Date.now() < giveUp) await new Promise((resolve) => setTimeout(resolve, 50));
    return kinds;
  });
  expect(refused).toEqual(['script-src-attr']);
  expect(await page.evaluate(() => '__ran' in window)).toBe(false);
});
