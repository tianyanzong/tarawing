'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
// What a customer pays depends on their membership level, and only the server decides.
serverRequire('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');
const test = require('node:test');
const { SUPER_ADMIN, startApiServer } = require('./support/apiServer');

const connectionString = process.env.TEST_DATABASE_URL;
const dbTest = connectionString ? test : test.skip;
const PASSWORD = 'quiet-harbour-42';
const DAY = 24 * 60 * 60 * 1000;

dbTest('orders are priced by membership level', { timeout: 600000 }, async (t) => {
  const api = await startApiServer(connectionString);
  t.after(() => api.stop());
  const { database } = api;
  async function expect(status, method, route, options) {
    const response = await api.call(method, route, options);
    assert.equal(response.status, status, `${method} ${route}: ${JSON.stringify(response.body)}`);
    return response.body.data === undefined ? response.body : response.body.data;
  }
  const root = (await expect(200, 'POST', '/api/admin/login', { body: SUPER_ADMIN })).token;
  const pricing = await expect(200, 'GET', '/api/pricing');
  assert.equal(pricing.forecast.deepInsights, 2900);
  const base = pricing.spreads.deepInsights;
  const off = (percent) => Math.ceil((base * (100 - percent)) / 100);

  async function member(email, level) {
    const registered = await expect(201, 'POST', '/api/auth/register', { body: { name: 'Mem', email, password: PASSWORD } });
    if (level) {
      const user = await database.one('SELECT id FROM users WHERE email=$1', [email]);
      const at = new Date().toISOString();
      await database.run(
        `INSERT INTO memberships (id,user_id,level,source,starts_at,ends_at,created_at)
         VALUES ($1,$2,$3,'admin',$4,$5,$4)`,
        [`mem_${email}`, user.id, level, at, new Date(Date.now() + 30 * DAY).toISOString()],
      );
    }
    return registered.token;
  }
  const reading = async (token, type = 'holy_triangle') => (
    await expect(201, 'POST', '/api/readings', { token, body: { type } })
  ).id;
  const order = (token, readingId, body = {}) => api.call('POST', '/api/orders', {
    token, body: { readingId, tier: 'deep_insights', ...body },
  });

  // A visitor sees list prices; a member's table is added after sign-in.
  const visitor = await expect(200, 'GET', '/api/pricing');
  assert.equal(visitor.member, undefined);
  assert.equal(visitor.membership.plans.vip.yearlyCents, 14900);
  assert.equal(visitor.membership.trialDays, 7);
  assert.equal(visitor.membership.discounts.length, 10);
  const normal = await member('normal@example.test');
  const advanced = await member('advanced@example.test', 'advanced');
  const vip = await member('vip@example.test', 'vip');
  const normalTable = (await expect(200, 'GET', '/api/pricing', { token: normal })).member;
  assert.equal(normalTable.level, 'normal');
  const priceOf = (table, key) => table.prices.find((row) => row.key === key);
  assert.deepEqual(priceOf(normalTable, 'deep_insights_forecast'), { key: 'deep_insights_forecast', baseCents: 2900, cents: 2900, discountPercent: 0 });
  assert.equal(normalTable.prices.length, 9);
  const advancedTable = (await expect(200, 'GET', '/api/pricing', { token: advanced })).member;
  assert.deepEqual(priceOf(advancedTable, 'deep_insights_forecast'), { key: 'deep_insights_forecast', baseCents: 2900, cents: 1740, discountPercent: 40 });
  assert.equal(priceOf(advancedTable, 'consultation').cents, 2940);
  assert.equal(priceOf((await expect(200, 'GET', '/api/pricing', { token: vip })).member, 'deep_insights_forecast').cents, 1450);

  // Orders: the amount is the server's, whatever the request says.
  for (const [token, cents, percent] of [[normal, base, 0], [advanced, off(40), 40], [vip, off(50), 50]]) {
    const readingId = await reading(token);
    const response = await order(token, readingId, { amountCents: 1, discountPercent: 100 });
    assert.equal(response.status, 201);
    assert.equal(response.body.data.amountCents, cents);
    const row = await database.one('SELECT amount_cents,list_price_cents,discount_percent FROM orders WHERE id=$1', [response.body.data.id]);
    assert.deepEqual(row, { amount_cents: cents, list_price_cents: base, discount_percent: percent });
    const view = await expect(200, 'GET', `/api/readings/${readingId}`, { token });
    assert.deepEqual(
      [view.pricing.deepInsightsCents, view.pricing.listCents, view.pricing.discountPercent],
      [cents, base, percent],
    );
  }

  // The admin's change reaches the next order; an order nobody has submitted is repriced.
  const repriced = await reading(advanced);
  const first = (await order(advanced, repriced)).body.data;
  const current = await database.one("SELECT value FROM settings WHERE key='membership'");
  assert.equal(current, null, 'nothing stored until an admin saves');
  const settings = (await expect(200, 'GET', '/api/pricing')).member;
  assert.equal(settings, undefined);
  await database.run(
    `INSERT INTO settings (key,value,updated_at) VALUES ('membership',$1,$2)`,
    [JSON.stringify({ discounts: { advanced: { deep_insights_spreads: 50 }, vip: { deep_insights_spreads: 100 } } }), new Date().toISOString()],
  );
  const again = await order(advanced, repriced);
  assert.equal(again.status, 200);
  assert.equal(again.body.data.id, first.id);
  assert.equal(again.body.data.amountCents, off(50));

  // Free for the member: paid at once, no payment step, in the writing queue.
  const free = await reading(vip);
  const freeOrder = await order(vip, free);
  assert.equal(freeOrder.status, 201);
  assert.equal(freeOrder.body.data.status, 'paid');
  assert.equal(freeOrder.body.data.amountCents, 0);
  const stored = await database.one('SELECT status,amount_cents,list_price_cents,discount_percent,channel FROM orders WHERE id=$1', [freeOrder.body.data.id]);
  assert.deepEqual(stored, { status: 'paid', amount_cents: 0, list_price_cents: base, discount_percent: 100, channel: 'member:free' });
  const queue = await expect(200, 'GET', '/api/admin/deep-insights-queue', { token: root });
  assert.ok(queue.some((row) => row.readingId === free), 'a free report waits to be written');
  assert.equal((await order(vip, free)).status, 400, 'no second order for the same report');
  assert.equal((await database.one('SELECT COUNT(*)::int AS c FROM orders WHERE reading_id=$1', [free])).c, 1);

  // Two requests together still make one order.
  const racing = await reading(vip);
  const both = await Promise.all([order(vip, racing), order(vip, racing)]);
  assert.deepEqual(both.map((r) => r.status).sort(), [201, 400]);
  assert.equal((await database.one('SELECT COUNT(*)::int AS c FROM orders WHERE reading_id=$1', [racing])).c, 1);
});
