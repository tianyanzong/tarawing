'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
// Behaviour of every API route: guards, main flows and key errors.
// Set ROUTE_TRANSCRIPT=<file> to also dump normalized responses, which can be
// diffed before and after a refactor.
serverRequire('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const test = require('node:test');
const jwt = serverRequire('jsonwebtoken');
const { JWT_SECRET, SUPER_ADMIN, startApiServer } = require('./support/apiServer');
const { eventually } = require('./support/fakeSmtp');

const connectionString = process.env.TEST_DATABASE_URL;
const routeTest = connectionString ? test : test.skip;

const DOMAINS = ['users', 'orders', 'readings', 'consults', 'settings', 'content'];

// [method, path, guard]
const ROUTES = [
  ['GET', '/api/health', 'public'],
  ['POST', '/api/auth/register', 'public'],
  ['POST', '/api/auth/login', 'public'],
  ['POST', '/api/auth/logout', 'public'],
  ['GET', '/api/auth/me', 'user'],
  ['PUT', '/api/auth/me', 'active'],
  ['POST', '/api/auth/change-password', 'active'],
  ['GET', '/api/auth/export', 'active'],
  ['POST', '/api/auth/delete-account', 'active'],
  ['POST', '/api/auth/forgot-password', 'public'],
  ['POST', '/api/auth/reset-password', 'public'],
  ['POST', '/api/auth/verify-email', 'public'],
  ['POST', '/api/auth/resend-verification', 'public'],
  ['POST', '/api/readings', 'optional'],
  ['GET', '/api/readings', 'active'],
  ['GET', '/api/readings/:id', 'optional'],
  ['DELETE', '/api/readings/:id', 'active'],
  ['POST', '/api/readings/:id/simple-report', 'optional'],
  ['POST', '/api/readings/:id/detail-preview', 'optional'],
  ['POST', '/api/readings/:id/detail', 'active'],
  ['GET', '/api/readings/:id/export-pdf', 'active'],
  ['POST', '/api/readings/:id/share', 'active'],
  ['DELETE', '/api/readings/:id/share', 'active'],
  ['PUT', '/api/readings/:id/outcome', 'active'],
  ['POST', '/api/readings/:id/follow-up', 'active'],
  ['GET', '/api/daily-card', 'active'],
  ['POST', '/api/daily-card', 'active'],
  ['GET', '/api/share/:key', 'public'],
  ['GET', '/api/share/:key/picture', 'public'],
  ['GET', '/api/pricing', 'public'],
  ['GET', '/api/orders', 'active'],
  ['POST', '/api/orders', 'active'],
  ['GET', '/api/orders/:id', 'active'],
  ['POST', '/api/orders/:id/submit-payment', 'active'],
  ['POST', '/api/orders/:id/refund-request', 'active'],
  ['DELETE', '/api/orders/:id/refund-request', 'active'],
  ['GET', '/api/membership', 'user'],
  ['POST', '/api/membership/orders', 'active'],
  ['POST', '/api/membership/trial', 'active'],
  ['GET', '/api/coupons', 'active'],
  ['POST', '/api/coupons', 'active'],
  ['GET', '/api/orders/:id/offers', 'active'],
  ['PUT', '/api/orders/:id/code', 'active'],
  ['DELETE', '/api/orders/:id/code', 'active'],
  ['POST', '/api/orders/:id/confirm-free', 'active'],
  ['POST', '/api/payments/notify/:channel', 'public'],
  ['GET', '/api/notifications', 'active'],
  ['GET', '/api/notifications/unread-count', 'active'],
  ['POST', '/api/notifications/read-all', 'active'],
  ['POST', '/api/notifications/:id/read', 'active'],
  ['POST', '/api/consultations', 'active'],
  ['GET', '/api/admin/features', 'admin'],
  ['PUT', '/api/admin/features', 'super'],
  ['GET', '/api/consultations', 'user'],
  ['GET', '/api/library', 'public'],
  ['GET', '/api/library/:slug', 'public'],
  ['GET', '/api/faq', 'public'],
  ['GET', '/api/places', 'public'],
  ['GET', '/api/settings', 'public'],
  ['GET', '/api/payment-methods', 'public'],
  ['GET', '/api/payment-images/:id', 'public'],
  ['POST', '/api/admin/login', 'public'],
  ['POST', '/api/admin/logout', 'public'],
  ['GET', '/api/admin/me', 'admin'],
  ['POST', '/api/admin/change-password', 'admin'],
  ['GET', '/api/admin/2fa', 'admin'],
  ['POST', '/api/admin/2fa/setup', 'admin'],
  ['POST', '/api/admin/2fa/confirm', 'admin'],
  ['PUT', '/api/admin/2fa/policy', 'super'],
  ['POST', '/api/admin/admins/:id/reset-2fa', 'super'],
  ['GET', '/api/admin/admins', 'super'],
  ['POST', '/api/admin/admins', 'super'],
  ['DELETE', '/api/admin/admins/:id', 'super'],
  ['GET', '/api/admin/stats', 'admin'],
  ['GET', '/api/admin/setup', 'perm:settings'],
  ['GET', '/api/admin/request-stats', 'perm:settings'],
  ['GET', '/api/admin/users', 'perm:users'],
  ['POST', '/api/admin/users/:id/role', 'perm:users'],
  ['DELETE', '/api/admin/users/:id', 'perm:users'],
  ['POST', '/api/admin/users/:id/contact', 'perm:users'],
  ['GET', '/api/admin/messages', 'perm:users'],
  ['POST', '/api/admin/messages', 'super'],
  ['POST', '/api/admin/users/:id/message', 'perm:users'],
  ['DELETE', '/api/admin/messages/:id', 'perm:users'],
  ['GET', '/api/admin/orders', 'perm:orders'],
  ['DELETE', '/api/admin/orders/:id', 'perm:orders'],
  ['POST', '/api/admin/orders/:id/restore', 'perm:orders'],
  ['POST', '/api/admin/orders/:id/verify-payment', 'perm:orders'],
  ['POST', '/api/admin/orders/:id/reject-payment', 'perm:orders'],
  ['POST', '/api/admin/orders/:id/refund', 'perm:orders'],
  ['POST', '/api/admin/orders/:id/decline-refund', 'perm:orders'],
  ['GET', '/api/admin/readings', 'perm:readings'],
  ['GET', '/api/admin/readings/:id', 'perm:readings'],
  ['GET', '/api/admin/deep-insights-queue', 'perm:readings,orders'],
  ['POST', '/api/admin/readings/:id/deep-insights/generate-ai', 'perm:readings,orders'],
  ['POST', '/api/admin/readings/:id/deep-insights/save-draft', 'perm:readings,orders'],
  ['POST', '/api/admin/readings/:id/deep-insights/save-manual', 'perm:readings,orders'],
  ['POST', '/api/admin/readings/:id/follow-up/generate-ai', 'perm:readings,orders'],
  ['GET', '/api/admin/readings/:id/generation/:jobId', 'perm:readings,orders'],
  ['POST', '/api/admin/readings/:id/follow-up/save-draft', 'perm:readings,orders'],
  ['POST', '/api/admin/readings/:id/follow-up/save-manual', 'perm:readings,orders'],
  ['POST', '/api/admin/readings/:id/notes', 'perm:readings'],
  ['GET', '/api/admin/consultations', 'perm:consults'],
  ['POST', '/api/admin/consultations/:id/reply', 'perm:consults'],
  ['GET', '/api/admin/settings', 'perm:settings'],
  ['PUT', '/api/admin/settings', 'perm:settings'],
  ['GET', '/api/admin/notification-texts', 'perm:settings'],
  ['POST', '/api/admin/settings/smtp/test', 'perm:settings'],
  ['GET', '/api/admin/membership', 'perm:settings'],
  ['PUT', '/api/admin/membership', 'perm:settings'],
  ['GET', '/api/admin/membership/overview', 'perm:settings'],
  ['GET', '/api/admin/promotions', 'perm:settings'],
  ['POST', '/api/admin/promotions', 'perm:settings'],
  ['PUT', '/api/admin/promotions/:id', 'perm:settings'],
  ['GET', '/api/admin/promotions/:id/codes', 'perm:settings'],
  ['PUT', '/api/admin/promotion-settings', 'perm:settings'],
  ['GET', '/api/admin/promotion-results', 'perm:settings'],
  ['GET', '/api/admin/users/:id/coupons', 'perm:users'],
  ['POST', '/api/admin/users/:id/coupons', 'perm:users'],
  ['DELETE', '/api/admin/users/:id/coupons/:couponId', 'perm:users'],
  ['POST', '/api/stripe/webhook', 'public'],
  ['POST', '/api/orders/:id/checkout', 'active'],
  ['POST', '/api/membership/portal', 'active'],
  ['GET', '/api/admin/stripe', 'super'],
  ['PUT', '/api/admin/stripe', 'super'],
  ['POST', '/api/admin/stripe/check', 'super'],
  ['POST', '/api/admin/users/:id/membership', 'perm:users'],
  ['GET', '/api/admin/audit-logs', 'perm:settings'],
  ['GET', '/api/admin/monitor', 'perm:settings'],
  ['POST', '/api/track', 'optional'],
  ['GET', '/api/admin/ai-usage', 'perm:settings'],
  ['GET', '/api/admin/visitors/summary', 'perm:settings'],
  ['GET', '/api/admin/visitors/recent', 'perm:settings'],
  ['GET', '/api/admin/articles', 'perm:content'],
  ['POST', '/api/admin/articles', 'perm:content'],
  ['DELETE', '/api/admin/articles/:id', 'perm:content'],
  ['GET', '/api/admin/faq', 'perm:content'],
  ['POST', '/api/admin/faq', 'perm:content'],
  ['DELETE', '/api/admin/faq/:id', 'perm:content'],
  ['GET', '/api/auth/sessions', 'user'],
  ['DELETE', '/api/auth/sessions/:id', 'user'],
  // Last, because they end the sign-ins the guard checks share.
  ['POST', '/api/auth/logout-everywhere', 'user'],
  ['POST', '/api/admin/logout-everywhere', 'admin'],
];

const matchers = ROUTES.map(([method, route]) => ({
  key: `${method} ${route}`,
  method,
  pattern: new RegExp(`^${route.replace(/:[a-z]+/gi, '[^/]+')}$`),
}));

const concretePath = (route) => route.replace(/:[a-z]+/gi, 'missing');

const FIXED_CARDS = [
  { position: 'Past', card: { name: 'The Fool', meaning: 'A new beginning.', reversed: false, arcana: 'major', num: 0 } },
  { position: 'Present', card: { name: 'The Tower', meaning: 'Sudden change.', reversed: true, arcana: 'major', num: 16 } },
  { position: 'Future', card: { name: 'The Star', meaning: 'Hope returns.', reversed: false, arcana: 'major', num: 17 } },
];

// Replaces values that legitimately differ between two runs.
function normalize(value, key = '') {
  if (Array.isArray(value)) {
    const items = value.map((entry) => normalize(entry));
    if (key === 'cards') return `<${items.length} cards>`;
    if (key === 'readingsByType' || items.every((item) => item && (item.slug || item.action))) {
      return items.sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
    }
    return items;
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, normalize(v, k)]));
  }
  if (typeof value !== 'string') return value;
  if (key === 'nextCursor') return '<cursor>';
  return value
    .replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, '<jwt>')
    .replace(/\b(usr|rd|ord|adm|ntf|cns|art|faq|log|shr|tok)_[0-9a-f]{20}\b/g, '<$1>')
    .replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z/g, '<ts>');
}

routeTest('API routes keep their guards and behaviour', { timeout: 600000 }, async (t) => {
  const api = await startApiServer(connectionString);
  t.after(() => api.stop());
  const { database } = api;
  const { createAuthToken } = serverRequire('./services/authTokenService');

  const hit = new Set();
  const transcript = [];

  async function call(method, route, options) {
    const bare = route.split('?')[0];
    const matched = matchers.find((m) => m.method === method && m.pattern.test(bare));
    if (matched) hit.add(matched.key);
    const response = await api.call(method, route, options);
    transcript.push({
      request: normalize(`${method} ${route}`).replace(/cursor=[\w-]+/, 'cursor=<cursor>'),
      status: response.status,
      body: normalize(response.body),
    });
    return response;
  }

  async function expect(status, method, route, options) {
    const response = await call(method, route, options);
    assert.equal(
      response.status, status,
      `${method} ${route} -> ${response.status} ${JSON.stringify(response.body)}`,
    );
    return response.body.data === undefined ? response.body : response.body.data;
  }

  const userToken = (id) => jwt.sign({ kind: 'user', id }, JWT_SECRET, { expiresIn: '1h' });
  const adminToken = (admin) => jwt.sign(
    { kind: 'admin', id: admin.id, username: admin.username, role: admin.role },
    JWT_SECRET, { expiresIn: '1h' },
  );

  const health = await expect(200, 'GET', '/api/health');
  assert.deepEqual(health, { status: 'ok' });

  // ── Accounts used throughout ─────────────────────────────────────
  const superLogin = await expect(200, 'POST', '/api/admin/login', { body: SUPER_ADMIN });
  const root = superLogin.token;
  await expect(200, 'POST', '/api/auth/logout');
  await expect(200, 'POST', '/api/admin/logout');
  await expect(401, 'POST', '/api/admin/login', { body: { username: SUPER_ADMIN.username, password: 'wrong' } });

  const scoped = {};
  for (const domain of [...DOMAINS, 'none']) {
    const admin = await expect(201, 'POST', '/api/admin/admins', {
      token: root,
      body: {
        username: `only-${domain}`, password: 'scoped-password', role: 'admin',
        permissions: domain === 'none' ? [] : [domain], currentPassword: SUPER_ADMIN.password,
      },
    });
    scoped[domain] = adminToken(admin);
  }

  const alice = await expect(201, 'POST', '/api/auth/register', {
    body: { name: 'Alice', email: 'Alice@example.test', password: 'alice-password' },
  });
  assert.equal(alice.verificationRequired, false);
  let aliceToken = alice.token;

  const banned = await expect(201, 'POST', '/api/auth/register', {
    body: { name: 'Banned', email: 'banned@example.test', password: 'banned-password' },
  });
  await expect(200, 'POST', `/api/admin/users/${banned.user.id}/role`, { token: root, body: { role: 'banned_temp' } });
  const bannedToken = userToken(banned.user.id);

  await t.test('guards', async () => {
    for (const [method, route, guard] of ROUTES) {
      const url = concretePath(route);
      const options = method === 'GET' || method === 'DELETE' ? {} : { body: {} };
      const label = `${method} ${route} (${guard})`;
      if (guard === 'public' || guard === 'optional') continue;

      assert.equal((await call(method, url, options)).status, 401, `${label} without a token`);

      if (guard === 'user' || guard === 'active') {
        assert.equal((await call(method, url, { ...options, token: root })).status, 401, `${label} with an admin token`);
        const status = (await call(method, url, { ...options, token: bannedToken })).status;
        if (guard === 'active') assert.equal(status, 403, `${label} as a banned user`);
        else assert.ok(![401, 403].includes(status), `${label} as a banned user got ${status}`);
        continue;
      }

      assert.equal((await call(method, url, { ...options, token: aliceToken })).status, 401, `${label} with a user token`);
      if (guard === 'admin') {
        const status = (await call(method, url, { ...options, token: scoped.none })).status;
        assert.ok(![401, 403].includes(status), `${label} as any admin got ${status}`);
        continue;
      }
      assert.equal((await call(method, url, { ...options, token: scoped.none })).status, 403, `${label} without permissions`);
      if (guard === 'super') continue;

      const allowed = guard.slice('perm:'.length).split(',');
      for (const domain of DOMAINS) {
        const status = (await call(method, url, { ...options, token: scoped[domain] })).status;
        if (allowed.includes(domain)) assert.ok(![401, 403].includes(status), `${label} as ${domain} got ${status}`);
        else assert.equal(status, 403, `${label} as ${domain}`);
      }
    }
  });

  await t.test('accounts', async () => {
    await expect(409, 'POST', '/api/auth/register', {
      body: { name: 'Again', email: 'alice@example.test', password: 'alice-password' },
    });
    await expect(200, 'POST', '/api/auth/login', { body: { email: 'alice@example.test', password: 'alice-password' } });
    await expect(401, 'POST', '/api/auth/login', { body: { email: 'alice@example.test', password: 'nope' } });
    await expect(403, 'POST', '/api/auth/login', { body: { email: 'banned@example.test', password: 'banned-password' } });

    await expect(200, 'GET', '/api/auth/me', { token: aliceToken });
    await expect(400, 'PUT', '/api/auth/me', { token: aliceToken, body: {} });
    const renamed = await expect(200, 'PUT', '/api/auth/me', { token: aliceToken, body: { name: 'Alice B' } });
    assert.equal(renamed.name, 'Alice B');
    await expect(409, 'PUT', '/api/auth/me', { token: aliceToken, body: { email: 'demo@tarawing.app', currentPassword: 'alice-password' } });
    const moved = await expect(200, 'PUT', '/api/auth/me', { token: aliceToken, body: { email: 'alice2@example.test', currentPassword: 'alice-password' } });
    assert.equal(moved.emailVerifiedAt, null);

    await expect(401, 'POST', '/api/auth/change-password', {
      token: aliceToken, body: { currentPassword: 'nope', newPassword: 'alice-password-2' },
    });
    const beforeChange = aliceToken;
    const changed = await expect(200, 'POST', '/api/auth/change-password', {
      token: aliceToken, body: { currentPassword: 'alice-password', newPassword: 'alice-password-2' },
    });
    aliceToken = changed.token;
    await expect(401, 'GET', '/api/auth/me', { token: beforeChange });
    const current = await expect(200, 'GET', '/api/auth/me', { token: aliceToken });
    assert.equal(current.tokenVersion, undefined);

    await expect(200, 'POST', '/api/auth/forgot-password', { body: { email: 'nobody@example.test' } });
    await expect(400, 'POST', '/api/auth/reset-password', {
      body: { token: 'x'.repeat(64), newPassword: 'alice-password-3' },
    });
    const reset = await createAuthToken(database, alice.user.id, 'password_reset');
    await expect(200, 'POST', '/api/auth/reset-password', {
      body: { token: reset.token, newPassword: 'alice-password-3' },
    });
    await expect(401, 'GET', '/api/auth/me', { token: aliceToken });
    ({ token: aliceToken } = await expect(200, 'POST', '/api/auth/login', {
      body: { email: 'alice2@example.test', password: 'alice-password-3' },
    }));

    await expect(400, 'POST', '/api/auth/verify-email', { body: { token: 'x'.repeat(64) } });
    const verification = await createAuthToken(database, alice.user.id, 'email_verification');
    await expect(200, 'POST', '/api/auth/verify-email', { body: { token: verification.token } });
    await expect(200, 'POST', '/api/auth/resend-verification', { body: { email: 'alice2@example.test' } });
  });

  let spreadId;
  let natalId;

  await t.test('readings', async () => {
    await expect(400, 'POST', '/api/readings', { body: { type: 'nonsense' } });
    await expect(400, 'POST', '/api/readings', { body: { type: 'astrology_natal' } });
    await expect(400, 'POST', '/api/readings', { body: { type: 'astrology_natal', birthDate: '1992-02-30' } });
    const natal = await expect(201, 'POST', '/api/readings', {
      body: {
        type: 'astrology_natal', birthDate: '1992-04-18', birthTime: '08:30',
        latitude: -33.8688, longitude: 151.2093, timezoneOffsetMinutes: 600,
      },
    });
    natalId = natal.id;
    assert.equal(natal.resultBasic.ascendant.sign, 'Taurus');
    const tarot = await expect(201, 'POST', '/api/readings', { body: { type: 'tarot' } });
    assert.equal(tarot.resultBasic.cards.length, 1);
    await expect(400, 'POST', '/api/readings', { body: { type: 'tarot', entropy: 'not-a-digest' } });
    const gesture = await expect(201, 'POST', '/api/readings', { body: { type: 'hexagram', entropy: 'ab'.repeat(32) } });
    assert.equal(gesture.resultBasic.cards.length, 7);
    const stored = await database.one('SELECT input_data FROM readings WHERE id=$1', [gesture.id]);
    assert.deepEqual(stored.input_data, { type: 'hexagram' }, 'the digest is used once and not kept');
    const spread = await expect(201, 'POST', '/api/readings', {
      token: aliceToken, body: { type: 'holy_triangle', question: 'Should I change jobs?' },
    });
    spreadId = spread.id;
    assert.equal(spread.resultBasic.cards.length, 3);
    // Pin the cards so every report derived from them is reproducible.
    await database.run('UPDATE readings SET result_basic=$1 WHERE id=$2', [
      JSON.stringify({ ...spread.resultBasic, cards: FIXED_CARDS }), spreadId,
    ]);

    await expect(200, 'GET', `/api/readings/${natalId}`);
    await expect(200, 'GET', `/api/readings/${spreadId}`, { token: aliceToken });
    await expect(403, 'GET', `/api/readings/${spreadId}`);
    await expect(404, 'GET', '/api/readings/missing');

    const page = await expect(200, 'GET', '/api/readings?limit=1', { token: aliceToken });
    assert.equal(page.items.length, 1);
    await expect(400, 'GET', '/api/readings?cursor=broken', { token: aliceToken });

    const anonymous = await expect(200, 'POST', `/api/readings/${natalId}/simple-report`);
    assert.equal(anonymous.saved, false);
    await expect(403, 'POST', `/api/readings/${spreadId}/simple-report`);
    await expect(404, 'POST', '/api/readings/missing/simple-report');
    const saved = await expect(200, 'POST', `/api/readings/${spreadId}/simple-report`, { token: aliceToken });
    assert.equal(saved.saved, true);
    await expect(200, 'POST', `/api/readings/${spreadId}/simple-report`, { token: aliceToken });

    const share = await expect(200, 'POST', `/api/readings/${spreadId}/share`, { token: aliceToken });
    await expect(200, 'GET', `/api/share/${share.shareKey}`);
    await expect(200, 'GET', `/api/share/${share.shareKey}/picture`);
    await expect(404, 'GET', '/api/share/missing');
    await expect(404, 'POST', '/api/readings/missing/share', { token: aliceToken });
    await expect(200, 'DELETE', `/api/readings/${spreadId}/share`, { token: aliceToken });

    await expect(402, 'GET', `/api/readings/${spreadId}/export-pdf`, { token: aliceToken });
    await expect(402, 'GET', `/api/readings/${spreadId}/export-pdf?tier=deep_insights`, { token: aliceToken });
    await expect(400, 'GET', `/api/readings/${spreadId}/export-pdf?tier=gold`, { token: aliceToken });
    await expect(404, 'GET', '/api/readings/missing/export-pdf', { token: aliceToken });

    await expect(404, 'DELETE', '/api/readings/missing', { token: aliceToken });
    await expect(200, 'DELETE', `/api/readings/${tarot.id}`, { token: aliceToken });
    await expect(404, 'GET', `/api/readings/${tarot.id}`);
  });

  await t.test('settings and public content', async () => {
    const invalid = [
      { currentPassword: SUPER_ADMIN.password, paymentMethods: [{ id: 'qr1', name: 'QR', enabled: true, order: 0 }] },
      { aiMechanism: { autoGenerateOnPayment: true, endpoints: [{ id: 'ai1', name: 'AI', adapter: 'anthropic', model: 'm', enabled: true, order: 0 }] } },
      { requireEmailVerification: true },
      { emailTemplates: [] },
      { pdfTemplates: [] },
    ];
    for (const body of invalid) await expect(400, 'PUT', '/api/admin/settings', { token: root, body });

    const current = await expect(200, 'GET', '/api/admin/settings', { token: root });
    for (const field of ['emailTemplates', 'pdfTemplates']) {
      const [first] = current[field];
      await expect(400, 'PUT', '/api/admin/settings', { token: root, body: { [field]: [first, first] } });
    }
    const freeform = {
      id: 'free1', name: 'Hello', subject: 'Hi', body: 'Hello there',
      createdAt: '2026-11-01T00:00:00.000Z', updatedAt: '2026-11-01T00:00:00.000Z',
    };
    await expect(400, 'PUT', '/api/admin/settings', { token: root, body: { freeformTemplates: [freeform, freeform] } });
    await expect(200, 'PUT', '/api/admin/settings', {
      token: root,
      body: {
        siteName: 'Tarawing',
        currentPassword: SUPER_ADMIN.password, paymentMethods: [{ id: 'qr1', name: 'Test QR', enabled: true, qrImage: 'data:image/png;base64,iVBORw0KGgo=', order: 5 }],
        emailTemplates: current.emailTemplates,
        pdfTemplates: current.pdfTemplates,
        freeformTemplates: [freeform],
        aiMechanism: { autoGenerateOnPayment: true, endpoints: [] },
      },
    });

    await expect(200, 'GET', '/api/settings');
    const methods = await expect(200, 'GET', '/api/payment-methods');
    assert.equal(methods.length, 1);
    await expect(200, 'GET', methods[0].qrImage);
    await expect(200, 'GET', '/api/pricing');
    const library = await expect(200, 'GET', '/api/library');
    await expect(200, 'GET', `/api/library/${library.map((a) => a.slug).sort()[0]}`);
    await expect(404, 'GET', '/api/library/missing');
    await expect(200, 'GET', '/api/faq');
    assert.equal((await expect(200, 'GET', '/api/places?q=chengdu'))[0].countryCode, 'CN');
    await expect(400, 'GET', '/api/places?q=');
    await expect(501, 'POST', '/api/payments/notify/bank', { body: {} });
    await expect(404, 'GET', '/api/nope');
  });

  await t.test('payments and reports', async () => {
    const deepOrder = async (readingId) => {
      const order = await expect(201, 'POST', '/api/orders', { token: aliceToken, body: { readingId, tier: 'deep_insights' } });
      await expect(200, 'POST', `/api/orders/${order.id}/submit-payment`, { token: aliceToken, body: { paymentMethodId: 'qr1' } });
      return order;
    };
    const view = () => expect(200, 'GET', `/api/readings/${spreadId}`, { token: aliceToken });

    // The detailed report is free: no order is created for it.
    await expect(404, 'POST', '/api/readings/missing/detail', { token: aliceToken });
    await expect(400, 'POST', '/api/orders', { token: aliceToken, body: { readingId: spreadId, tier: 'detail' } });
    const opened = await expect(200, 'POST', `/api/readings/${spreadId}/detail`, { token: aliceToken });
    assert.match(opened.detailedReport, /HOW THE CARDS CONNECT/);
    const none = await database.one('SELECT COUNT(*)::int AS c FROM orders WHERE reading_id=$1', [spreadId]);
    assert.equal(none.c, 0);
    const pdf = await expect(200, 'GET', `/api/readings/${spreadId}/export-pdf`, { token: aliceToken });
    assert.equal(pdf.magic, '%PDF');

    await expect(404, 'POST', '/api/orders', { token: aliceToken, body: { readingId: 'missing', tier: 'deep_insights' } });
    const order = await expect(201, 'POST', '/api/orders', { token: aliceToken, body: { readingId: spreadId, tier: 'deep_insights' } });
    assert.match(order.reference, /^TW-[0-9A-F]{8}$/);
    const reused = await expect(200, 'POST', '/api/orders', { token: aliceToken, body: { readingId: spreadId, tier: 'deep_insights' } });
    assert.deepEqual([reused.reused, reused.id, reused.reference], [true, order.id, order.reference]);
    await expect(200, 'GET', '/api/orders', { token: aliceToken });
    await expect(400, 'GET', '/api/orders?cursor=broken', { token: aliceToken });
    await expect(200, 'GET', `/api/orders/${order.id}`, { token: aliceToken });
    await expect(404, 'GET', '/api/orders/missing', { token: aliceToken });

    // Memberships use their own account, so Alice keeps paying list prices below.
    await database.run(
      `INSERT INTO users (id,name,email,password,role,created_at,updated_at)
       VALUES ('usr_mina','Mina','mina@example.test','x','normal',$1,$1)`, [new Date().toISOString()],
    );
    const member = userToken('usr_mina');
    assert.equal((await expect(200, 'GET', '/api/membership', { token: member })).level, 'normal');
    await expect(400, 'POST', '/api/membership/orders', { token: member, body: { level: 'vip' } });
    await expect(201, 'POST', '/api/membership/orders', { token: member, body: { level: 'vip', period: 'yearly' } });
    assert.equal((await expect(200, 'POST', '/api/membership/trial', { token: member })).level, 'advanced');
    await expect(400, 'POST', '/api/membership/trial', { token: member });

    // Card payments: nothing is set up here, so none can start and the webhook trusts nothing.
    await expect(400, 'POST', '/api/stripe/webhook', { body: {} });
    await expect(400, 'POST', `/api/orders/${order.id}/checkout`, { token: member });
    await expect(400, 'POST', '/api/membership/portal', { token: member });
    assert.equal((await expect(200, 'GET', '/api/admin/stripe', { token: root })).ready, false);
    await expect(200, 'PUT', '/api/admin/stripe', { token: root, body: { enabled: false, mode: 'test' } });
    await expect(503, 'POST', '/api/admin/stripe/check', { token: root });
    assert.ok((await expect(200, 'POST', `/api/readings/${natalId}/detail-preview`)).preview);

    const submit = `/api/orders/${order.id}/submit-payment`;
    const paying = { paymentMethodId: 'qr1', paymentReference: 'BANK-778899' };
    await expect(400, 'POST', submit, { token: aliceToken, body: { paymentMethodId: 'missing' } });
    await expect(404, 'POST', '/api/orders/missing/submit-payment', { token: aliceToken, body: paying });
    await expect(400, 'POST', `/api/admin/orders/${order.id}/verify-payment`, { token: root });
    const submitted = await expect(200, 'POST', submit, { token: aliceToken, body: paying });
    assert.equal(submitted.status, 'deep_insights_tobepaid');
    assert.equal((await expect(200, 'POST', submit, { token: aliceToken, body: paying })).alreadySubmitted, true);
    // A payment being checked cannot be lost by deleting the reading.
    await expect(409, 'DELETE', `/api/readings/${spreadId}`, { token: aliceToken });

    // Admins can find what is waiting, by status, reference or email.
    for (const query of ['status=to_verify', `q=${order.reference}`, 'q=BANK-778', 'q=alice']) {
      const found = await expect(200, 'GET', `/api/admin/orders?${query}`, { token: root });
      const row = found.items.find((item) => item.id === order.id);
      assert.ok(row, query);
      assert.deepEqual([row.paymentReference, row.paymentMethodName], ['BANK-778899', 'Test QR']);
      assert.ok(row.submittedAt);
    }
    const waiting = (await expect(200, 'GET', '/api/admin/stats', { token: root })).waiting;
    assert.equal(waiting.awaitingVerification, 1);
    assert.ok(waiting.oldestSubmittedAt);

    await expect(404, 'POST', '/api/admin/orders/missing/verify-payment', { token: root });
    await expect(404, 'POST', '/api/admin/orders/missing/reject-payment', { token: root });
    await expect(200, 'POST', `/api/admin/orders/${order.id}/reject-payment`, { token: root, body: { reason: 'Amount did not match' } });
    await expect(400, 'POST', `/api/admin/orders/${order.id}/reject-payment`, { token: root });
    const rejected = (await view()).deepInsights;
    assert.deepEqual([rejected.orderStatus, rejected.reviewNote, rejected.reference], ['failed', 'Amount did not match', order.reference]);

    await expect(402, 'POST', `/api/admin/readings/${spreadId}/deep-insights/generate-ai`, { token: root });
    await expect(402, 'POST', `/api/admin/readings/${spreadId}/deep-insights/save-manual`, { token: root, body: { text: 'Too early' } });
    await expect(402, 'POST', `/api/admin/readings/${spreadId}/deep-insights/save-draft`, { token: root, body: { text: 'Too early' } });

    await expect(200, 'POST', submit, { token: aliceToken, body: paying });
    await expect(200, 'POST', `/api/admin/orders/${order.id}/verify-payment`, { token: root });
    assert.equal((await expect(200, 'POST', `/api/admin/orders/${order.id}/verify-payment`, { token: root })).alreadyVerified, true);
    await expect(400, 'POST', submit, { token: aliceToken, body: paying });
    await expect(400, 'POST', '/api/orders', { token: aliceToken, body: { readingId: spreadId, tier: 'deep_insights' } });
    const queue = await expect(200, 'GET', '/api/admin/deep-insights-queue', { token: root });
    assert.ok(queue.some((row) => row.orderId === order.id));
    await expect(409, 'DELETE', `/api/readings/${spreadId}`, { token: aliceToken });

    await expect(404, 'POST', '/api/admin/readings/missing/deep-insights/generate-ai', { token: root });
    const writing = await expect(202, 'POST', `/api/admin/readings/${spreadId}/deep-insights/generate-ai`, { token: root });
    const progress = `/api/admin/readings/${spreadId}/generation/${writing.id}`;
    await eventually(async () => (await expect(200, 'GET', progress, { token: root })).status === 'failed', 'the draft failed');
    await expect(404, 'GET', `/api/admin/readings/${natalId}/generation/${writing.id}`, { token: root });
    await expect(400, 'POST', `/api/admin/readings/${spreadId}/deep-insights/save-manual`, { token: root, body: { text: '' } });
    await expect(404, 'POST', '/api/admin/readings/missing/deep-insights/save-manual', { token: root, body: { text: 'x' } });

    // A draft stays with the admin until it is published.
    await expect(200, 'POST', `/api/admin/readings/${spreadId}/deep-insights/save-draft`, { token: root, body: { text: 'Draft only' } });
    const drafted = await view();
    assert.deepEqual([drafted.deepInsights.pending, drafted.deepInsights.report], [true, null]);
    assert.doesNotMatch(JSON.stringify(drafted), /Draft only/);
    assert.equal((await expect(200, 'GET', `/api/admin/readings/${spreadId}`, { token: root })).deepInsightsDraft, 'Draft only');
    assert.equal((await expect(200, 'GET', '/api/admin/stats', { token: root })).waiting.draftsToReview, 1);

    const announced = async () => (await database.one(
      "SELECT COUNT(*)::int AS c FROM notifications WHERE type='report' AND user_id=$1", [alice.user.id],
    )).c;
    const before = await announced();
    const publish = `/api/admin/readings/${spreadId}/deep-insights/save-manual`;
    await expect(200, 'POST', publish, { token: root, body: { text: 'Manual insight' } });
    await expect(200, 'POST', publish, { token: root, body: { text: 'Manual insight, revised' } });
    assert.equal(await announced(), before + 1, 'only the first publication is announced');
    assert.equal((await view()).deepInsights.report, 'Manual insight, revised');
    await expect(200, 'GET', `/api/readings/${spreadId}/export-pdf?tier=deep_insights`, { token: aliceToken });

    // An anonymous draw is claimed by the first account that acts on it.
    const claimed = await expect(200, 'POST', `/api/readings/${natalId}/detail`, { token: aliceToken });
    assert.equal(claimed.status, 'detail_unpaid');
    await expect(200, 'GET', `/api/admin/readings/${natalId}`, { token: root });

    // Auto-generation switched off: a verified Deep Insights order only queues.
    await expect(200, 'PUT', '/api/admin/settings', { token: root, body: { aiMechanism: { autoGenerateOnPayment: false, endpoints: [] } } });
    const natalDeep = await deepOrder(natalId);
    await expect(200, 'POST', `/api/admin/orders/${natalDeep.id}/verify-payment`, { token: root });

    await expect(404, 'POST', `/api/orders/${order.id}/refund`, { token: aliceToken });
    const asking = `/api/orders/${order.id}/refund-request`;
    await expect(400, 'POST', asking, { token: aliceToken, body: { reason: 'x'.repeat(501) } });
    assert.equal((await expect(201, 'POST', asking, { token: aliceToken, body: { reason: 'Changed my mind' } })).request.status, 'open');
    await expect(409, 'POST', asking, { token: aliceToken, body: {} });
    await expect(200, 'DELETE', asking, { token: aliceToken });
    await expect(201, 'POST', asking, { token: aliceToken, body: {} });
    await expect(400, 'POST', `/api/admin/orders/${order.id}/decline-refund`, { token: root, body: { reason: '  ' } });
    await expect(200, 'POST', `/api/admin/orders/${order.id}/decline-refund`, { token: root, body: { reason: 'Already used' } });
    await expect(200, 'POST', `/api/admin/orders/${order.id}/refund`, { token: root });
    await expect(400, 'POST', `/api/admin/orders/${order.id}/refund`, { token: root });
    await expect(404, 'POST', '/api/admin/orders/missing/refund', { token: root });

    // A question asking for help is answered with help, and nothing is stored.
    const count = async () => (await database.one('SELECT COUNT(*)::int AS c FROM readings')).c;
    const stored = await count();
    const help = await expect(422, 'POST', '/api/readings', { body: { type: 'tarot', question: 'I want to end my life' } });
    assert.match(help.error, /988/);
    assert.equal(await count(), stored);

    const notices = await expect(200, 'GET', '/api/notifications', { token: aliceToken });
    const unread = await expect(200, 'GET', '/api/notifications/unread-count', { token: aliceToken });
    assert.equal(unread.count, notices.length);
    await expect(200, 'POST', `/api/notifications/${notices[0].id}/read`, { token: aliceToken });
    await expect(200, 'GET', '/api/notifications/unread-count', { token: aliceToken });
  });

  await t.test('transits and synastry', async () => {
    const birth = { birthDate: '1992-04-18', birthTime: '08:30', latitude: -33.8688, longitude: 151.2093 };
    const partner = { birthDate: '1990-11-02', name: 'Ben' };
    await expect(400, 'POST', '/api/readings', { body: { type: 'astrology_transit' } });
    await expect(400, 'POST', '/api/readings', { body: { type: 'astrology_synastry', ...birth } });
    await expect(400, 'POST', '/api/readings', { body: { type: 'astrology_synastry', partner } });
    const transit = await expect(201, 'POST', '/api/readings', {
      token: aliceToken, body: { type: 'astrology_transit', ...birth, transitDate: '2024-06-21' },
    });
    assert.equal(transit.resultBasic.kind, 'transit');
    const pair = await expect(201, 'POST', '/api/readings', {
      token: aliceToken, body: { type: 'astrology_synastry', ...birth, partner },
    });
    assert.equal(pair.resultBasic.second.name, 'Ben');

    // New categories are priced from seeded settings, not the fallback.
    for (const reading of [transit, pair]) {
      await expect(200, 'POST', `/api/readings/${reading.id}/simple-report`, { token: aliceToken });
      const view = await expect(200, 'GET', `/api/readings/${reading.id}`, { token: aliceToken });
      assert.equal(view.pricing.deepInsightsCents, 2900);
      const detail = await expect(200, 'POST', `/api/readings/${reading.id}/detail`, { token: aliceToken });
      assert.match(detail.detailedReport, /GUIDANCE/);
      const share = await expect(200, 'POST', `/api/readings/${reading.id}/share`, { token: aliceToken });
      const shared = await expect(200, 'GET', `/api/share/${share.shareKey}`);
      assert.doesNotMatch(JSON.stringify(shared), /utcDate|timeZone|offsetMinutes|Australia|1992-04|1990-11/);
    }

    const natalReading = await expect(201, 'POST', '/api/readings', { token: aliceToken, body: { type: 'astrology_natal', ...birth } });
    const natalShare = await expect(200, 'POST', `/api/readings/${natalReading.id}/share`, { token: aliceToken });
    const sharedNatal = await expect(200, 'GET', `/api/share/${natalShare.shareKey}`);
    assert.doesNotMatch(JSON.stringify(sharedNatal), /utcDate|timeZone|offsetMinutes|Australia|1992-04/);
    assert.ok(sharedNatal.resultBasic.planets.length > 0);

    // A save without the new categories keeps their prices; a save with them changes them.
    const price = (detail) => ({ detail, deepInsights: detail + 1 });
    const original = { tarot: price(299), astrology: price(599), spreads: price(399) };
    await expect(200, 'PUT', '/api/admin/settings', { token: root, body: { pricing: { ...original, transit: price(111), synastry: price(222) } } });
    await expect(200, 'PUT', '/api/admin/settings', { token: root, body: { pricing: original } });
    const prices = await expect(200, 'GET', '/api/pricing');
    assert.equal(prices.transit.detail, 111);
    assert.equal(prices.synastry.deepInsights, 223);
    // A reading ordered after the price change is charged the new price.
    const later = await expect(201, 'POST', '/api/readings', {
      token: aliceToken, body: { type: 'astrology_transit', ...birth },
    });
    const order = await expect(201, 'POST', '/api/orders', { token: aliceToken, body: { readingId: later.id, tier: 'deep_insights' } });
    assert.equal(order.amountCents, 112);
    // An order nobody has paid yet follows a later price change.
    await expect(200, 'PUT', '/api/admin/settings', { token: root, body: { pricing: { ...original, transit: price(500) } } });
    const again = await expect(200, 'POST', '/api/orders', { token: aliceToken, body: { readingId: later.id, tier: 'deep_insights' } });
    assert.deepEqual([again.id, again.amountCents, again.reference], [order.id, 501, order.reference]);
  });

  await t.test('admin management', async () => {
    await expect(200, 'GET', '/api/admin/me', { token: root });
    await expect(200, 'GET', '/api/admin/stats', { token: root });
    const admins = await expect(200, 'GET', '/api/admin/admins', { token: root });
    await expect(409, 'POST', '/api/admin/admins', { token: root, body: { username: 'only-none', password: 'scoped-password', currentPassword: SUPER_ADMIN.password } });
    const me = admins.find((a) => a.username === SUPER_ADMIN.username);
    await expect(400, 'DELETE', `/api/admin/admins/${me.id}`, { token: root, body: { currentPassword: SUPER_ADMIN.password } });
    const spare = admins.find((a) => a.username === 'only-none');
    await expect(200, 'DELETE', `/api/admin/admins/${spare.id}`, { token: root, body: { currentPassword: SUPER_ADMIN.password } });

    await expect(200, 'GET', '/api/admin/users?q=Alice', { token: root });
    // A percent sign is looked for as it is written, not as "anything".
    assert.deepEqual((await expect(200, 'GET', '/api/admin/users?q=%25', { token: root })).items, []);
    await expect(400, 'GET', '/api/admin/users?cursor=broken', { token: root });
    await expect(400, 'POST', `/api/admin/users/${banned.user.id}/role`, { token: root, body: { role: 'king' } });
    const membershipView = await expect(200, 'GET', '/api/admin/membership', { token: root });
    await expect(200, 'PUT', '/api/admin/membership', { token: root, body: membershipView.settings });
    await expect(400, 'PUT', '/api/admin/membership', { token: root, body: {} });
    await expect(404, 'POST', '/api/admin/users/missing/membership', { token: root, body: { level: 'vip', days: 30 } });
    await expect(200, 'POST', `/api/admin/users/${banned.user.id}/membership`, { token: root, body: { level: 'vip', days: 30 } });
    await expect(404, 'POST', '/api/admin/users/missing/contact', { token: root, body: { subject: 's', body: 'b' } });
    await expect(400, 'POST', `/api/admin/users/${alice.user.id}/contact`, { token: root, body: { subject: 's', body: 'b' } });
    await expect(400, 'POST', '/api/admin/settings/smtp/test', { token: root, body: { to: 'a@example.test' } });

    const orders = await expect(200, 'GET', '/api/admin/orders?status=paid&limit=2', { token: root });
    await expect(400, 'GET', '/api/admin/orders?cursor=broken', { token: root });
    const gone = orders.items[0].id;
    const listed = async (query) => (await expect(200, 'GET', `/api/admin/orders?limit=100${query}`, { token: root }))
      .items.map((item) => item.id);
    await expect(200, 'DELETE', `/api/admin/orders/${gone}`, { token: root });
    assert.equal((await listed('')).includes(gone), false);
    assert.deepEqual(await listed('&removed=true'), [gone]);
    assert.deepEqual(await listed('&removed=true&status=failed'), []);
    await expect(200, 'POST', `/api/admin/orders/${gone}/restore`, { token: root });
    assert.equal((await listed('')).includes(gone), true);
    assert.deepEqual(await listed('&removed=true'), []);

    await expect(200, 'GET', '/api/admin/readings?type=holy_triangle', { token: root });
    await expect(400, 'GET', '/api/admin/readings?cursor=broken', { token: root });
    await expect(400, 'GET', '/api/admin/readings?type=unknown', { token: root });
    await expect(400, 'GET', `/api/admin/readings?q=${'x'.repeat(201)}`, { token: root });
    assert.equal((await expect(200, 'GET', `/api/admin/readings?q=${spreadId}`, { token: root })).items[0].id, spreadId);
    assert.ok((await expect(200, 'GET', '/api/admin/request-stats?days=7', { token: root })).total);
    await expect(400, 'GET', '/api/admin/request-stats?days=31', { token: root });
    await expect(404, 'GET', '/api/admin/readings/missing', { token: root });
    await expect(200, 'POST', `/api/admin/readings/${spreadId}/notes`, { token: root, body: { notes: 'Checked' } });
    await expect(200, 'GET', `/api/admin/readings/${spreadId}`, { token: root });

    await expect(200, 'PUT', '/api/admin/features', { token: root, body: { consultationsEnabled: true } });
    // Questions are free here: payment is covered in consultation.paid.integration.test.js.
    await database.run(
      `INSERT INTO settings (key,value,updated_at) VALUES ('membership',$1,$2) ON CONFLICT (key) DO UPDATE SET value=$1, updated_at=$2`,
      [JSON.stringify({ consultationCents: 0 }), new Date().toISOString()],
    );
    await expect(200, 'GET', '/api/admin/features', { token: root });
    await expect(400, 'POST', '/api/consultations', { token: aliceToken, body: {} });
    const consult = await expect(201, 'POST', '/api/consultations', { token: aliceToken, body: { question: 'Mine?' } });
    await expect(200, 'GET', '/api/consultations', { token: aliceToken });
    await expect(200, 'POST', `/api/admin/consultations/${consult.id}/reply`, { token: root, body: { reply: 'Yes' } });
    await expect(200, 'GET', '/api/admin/consultations', { token: root });

    const article = { title: 'T', slug: 'route-test', category: 'c', body: 'b' };
    const created = await expect(201, 'POST', '/api/admin/articles', { token: root, body: article });
    await expect(200, 'POST', '/api/admin/articles', { token: root, body: { ...article, id: created.id, title: 'T2' } });
    await expect(200, 'GET', '/api/admin/articles', { token: root });
    await expect(200, 'DELETE', `/api/admin/articles/${created.id}`, { token: root });
    const faq = await expect(201, 'POST', '/api/admin/faq', { token: root, body: { question: 'q', answer: 'a', sortOrder: 50 } });
    await expect(200, 'GET', '/api/admin/faq', { token: root });
    await expect(200, 'DELETE', `/api/admin/faq/${faq.id}`, { token: root });

    const doomed = await expect(200, 'GET', '/api/admin/users?q=Banned', { token: root });
    await expect(200, 'DELETE', `/api/admin/users/${doomed.items[0].id}`, { token: root });
  });

  await t.test('mail failures are recorded, not fatal', async () => {
    await expect(200, 'PUT', '/api/admin/settings', {
      token: root,
      body: {
        requireEmailVerification: true,
        currentPassword: SUPER_ADMIN.password,
        smtp: {
          enabled: true, host: '127.0.0.1', port: 1, secure: false, username: '', password: 'secret',
          fromName: 'Tarawing', fromEmail: 'from@example.test', replyTo: '', publicSiteUrl: 'http://localhost:3300',
        },
      },
    });
    const carol = await expect(201, 'POST', '/api/auth/register', {
      body: { name: 'Carol', email: 'carol@example.test', password: 'carol-password' },
    });
    assert.equal(carol.verificationRequired, true);
    assert.equal(carol.verificationEmailSent, true, 'on its way: a failure is recorded, and tried again');
    assert.equal(carol.token, undefined);
    await expect(403, 'POST', '/api/auth/login', { body: { email: 'carol@example.test', password: 'carol-password' } });
    await expect(200, 'PUT', '/api/auth/me', { token: aliceToken, body: { email: 'alice3@example.test', currentPassword: 'alice-password-3' } });
    await expect(200, 'POST', '/api/auth/resend-verification', { body: { email: 'carol@example.test' } });
    await expect(200, 'POST', '/api/auth/forgot-password', { body: { email: 'carol@example.test' } });
    await expect(502, 'POST', '/api/admin/settings/smtp/test', { token: root, body: { to: 'a@example.test' } });
    await expect(502, 'POST', `/api/admin/users/${alice.user.id}/contact`, { token: root, body: { subject: 's', body: 'b' } });
    await expect(200, 'POST', `/api/admin/readings/${natalId}/deep-insights/save-manual`, { token: root, body: { text: 'Edited' } });

    // Queued mail is sent after the response; give it time to fail and log.
    await new Promise((resolve) => setTimeout(resolve, 3000));
    const monitor = await expect(200, 'GET', '/api/admin/monitor?limit=200', { token: root });
    for (const eventType of [
      'email.verification.error', 'email.password_reset.error', 'email.smtp_test.error',
      'email.contact.error', 'email.report_ready.error',
    ]) assert.ok(monitor.eventTypes.includes(eventType), `${eventType} was not recorded`);
    await expect(200, 'GET', '/api/admin/monitor?eventType=payment.verify&from=2000-01-01T00:00:00Z&to=2100-01-01T00:00:00Z', { token: root });
    await expect(400, 'GET', '/api/admin/monitor?limit=0', { token: root });
    await expect(200, 'GET', '/api/admin/audit-logs', { token: root });
  });

  await t.test('visitor statistics count what they should and keep what they promise', async () => {
    const phone = { 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148' };
    const desktop = { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36' };
    await expect(204, 'POST', '/api/track', { headers: phone, body: { path: '/tarot?deck=tarot', referrer: 'https://www.example.org/post?x=1' } });
    await expect(204, 'POST', '/api/track', { headers: desktop, body: { path: '/readings/rd_0123456789abcdef0123' } });
    await expect(204, 'POST', '/api/track', { headers: desktop, body: { path: '/admin/users' } });
    await expect(204, 'POST', '/api/track', { headers: { 'user-agent': 'Googlebot/2.1' }, body: { path: '/faq' } });
    await expect(204, 'POST', '/api/track', { headers: { ...desktop, dnt: '1' }, body: { path: '/faq' } });
    await expect(400, 'POST', '/api/track', { headers: desktop, body: {} });
    const stored = await database.all('SELECT path,referrer,device,signed_in FROM page_views ORDER BY at');
    assert.deepEqual(stored.map((row) => row.path), ['/tarot', '/readings/:id']);
    assert.deepEqual(stored.map((row) => row.referrer), ['example.org', null]);
    assert.deepEqual(stored.map((row) => row.device), ['mobile', 'desktop']);
    assert.equal(stored.some((row) => row.signed_in), false);

    const dayAgo = (days) => new Date(Date.now() - days * 86400000).toISOString();
    const insert = (days, visitor, path) => database.run(
      'INSERT INTO page_views (id,at,day,path,referrer,visitor,device,signed_in) VALUES ($1,$2,$3,$4,NULL,$5,$6,false)',
      [`pv_${days}_${visitor}_${path}_${Math.random()}`, dayAgo(days), dayAgo(days).slice(0, 10), path, visitor, 'desktop'],
    );
    await insert(5, 'aaaa', '/faq'); await insert(5, 'aaaa', '/faq'); await insert(5, 'bbbb', '/library');
    await insert(40, 'cccc', '/faq');
    // The server did its upkeep when it started. This is what its timer does next.
    const visits = serverRequire('./repositories/visits');
    await visits.rollUpFinishedDays(database, dayAgo(0).slice(0, 10));
    await visits.pruneBefore(database, dayAgo(30).slice(0, 10));

    const summary = await expect(200, 'GET', '/api/admin/visitors/summary?days=7', { token: root });
    assert.equal((await expect(200, 'GET', '/api/admin/ai-usage?days=7', { token: root })).series.length, 7);
    await expect(400, 'GET', '/api/admin/ai-usage?days=0', { token: root });
    assert.equal(summary.series.length, 7);
    const earlier = summary.series.find((row) => row.day === dayAgo(5).slice(0, 10));
    assert.deepEqual([earlier.views, earlier.visitors], [3, 2]);
    assert.equal(summary.series.at(-1).views, 2);
    assert.equal(summary.totals.views, 5);
    assert.equal(summary.topPages[0].path, '/faq');

    // The 40-day-old raw row is gone, but its day is still counted.
    assert.equal((await database.one('SELECT COUNT(*)::int AS c FROM page_views WHERE day=$1', [dayAgo(40).slice(0, 10)])).c, 0);
    const long = await expect(200, 'GET', '/api/admin/visitors/summary?days=60', { token: root });
    assert.equal(long.series.find((row) => row.day === dayAgo(40).slice(0, 10)).views, 1);
    assert.equal((await database.one('SELECT COUNT(*)::int AS c FROM page_views WHERE day=$1', [dayAgo(5).slice(0, 10)])).c, 3);
    await expect(400, 'GET', '/api/admin/visitors/summary?days=0', { token: root });

    const recent = await expect(200, 'GET', '/api/admin/visitors/recent', { token: root });
    assert.deepEqual(recent.referrers, [{ host: 'example.org', views: 1 }]);
    assert.ok(recent.devices.some((row) => row.device === 'mobile'));
    assert.ok(recent.pages.some((row) => row.path === '/tarot'));
    assert.equal(recent.rows.length, 5);
    assert.ok(recent.rows.every((row) => !('visitor' in row) || row.visitor.length <= 6));
  });

  await t.test('rate limit covers the sensitive auth routes', async () => {
    let limited = false;
    for (let attempt = 0; attempt < 25 && !limited; attempt += 1) {
      limited = (await api.call('POST', '/api/admin/login', { body: {} })).status === 429;
    }
    assert.ok(limited);
    for (const route of [
      '/api/auth/register', '/api/auth/login', '/api/auth/forgot-password',
      '/api/auth/reset-password', '/api/auth/resend-verification', '/api/admin/login',
    ]) await expect(429, 'POST', route, { body: {} });
    await expect(400, 'POST', '/api/auth/verify-email', { body: {} });
  });

  const missed = ROUTES.map(([method, route]) => `${method} ${route}`).filter((key) => !hit.has(key));
  assert.deepEqual(missed, [], 'every route must be exercised');

  if (process.env.ROUTE_TRANSCRIPT) {
    await fs.writeFile(process.env.ROUTE_TRANSCRIPT, `${JSON.stringify(transcript, null, 1)}\n`);
  }
});
