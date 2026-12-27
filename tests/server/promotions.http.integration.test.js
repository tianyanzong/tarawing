'use strict';
// Discount codes over HTTP: registration by invitation, permissions, a card membership whose
// first payment is reduced, and what export and account removal do with coupons.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
serverRequire('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');
const test = require('node:test');
const { signPayload } = serverRequire('./domain/stripe');
const { SUPER_ADMIN, startApiServer } = require('./support/apiServer');
const { fakeStripe } = require('./support/fakeStripe');

const connectionString = process.env.TEST_DATABASE_URL;
const dbTest = connectionString ? test : test.skip;
const PASSWORD = 'quiet-harbour-42';
const SECRET_KEY = 'sk_test_abcdefgh1234';
const WEBHOOK_SECRET = ['whsec', 'integration', 'test'].join('_');

dbTest('discount codes and invitations over HTTP', { timeout: 300000 }, async (t) => {
  const stripe = await fakeStripe();
  t.after(() => stripe.stop());
  const api = await startApiServer(connectionString, { env: { STRIPE_API_BASE: stripe.url } });
  t.after(() => api.stop());
  const { database } = api;
  async function expect(status, method, route, options) {
    const response = await api.call(method, route, options);
    assert.equal(response.status, status, `${method} ${route}: ${JSON.stringify(response.body)}`);
    return response.body.data === undefined ? response.body : response.body.data;
  }
  const root = (await expect(200, 'POST', '/api/admin/login', { body: SUPER_ADMIN })).token;
  const register = (email, invite) => expect(201, 'POST', '/api/auth/register', { body: { name: 'Promo', email, password: PASSWORD, invite } });
  const inviter = await register('inviter@example.test', 'not-a-code');
  const { invite, coupons } = await expect(200, 'GET', '/api/coupons', { token: inviter.token });
  assert.equal(coupons.length, 1, 'a new account has its new-customer coupon');
  assert.equal(coupons[0].amountOffCents, 500);
  assert.match(invite.code, /^[A-Z2-9]{10}$/);
  const { token, user } = await register('friend@example.test', invite.code);
  await expect(200, 'PUT', '/api/admin/stripe', {
    token: root, body: { enabled: true, mode: 'test', testEmails: ['friend@example.test'], secretKey: SECRET_KEY, webhookSecret: WEBHOOK_SECRET },
  });

  let eventNumber = 0;
  const send = async (object, type) => {
    eventNumber += 1;
    const payload = JSON.stringify({ id: `evt_${eventNumber}`, type, data: { object } });
    const response = await api.call('POST', '/api/stripe/webhook', {
      rawBody: payload, headers: { 'Stripe-Signature': signPayload(payload, WEBHOOK_SECRET, Math.floor(Date.now() / 1000)) },
    });
    assert.equal(response.status, 200, JSON.stringify(response.body));
  };
  const orderRow = (id) => database.one('SELECT * FROM orders WHERE id=$1', [id]);

  await t.test('the admin creates codes, and each change is written down', async () => {
    const body = { kind: 'site', name: 'Christmas', code: 'xmas5', amountOffCents: 500, showAtCheckout: true };
    await expect(400, 'POST', '/api/admin/promotions', { token: root, body: { ...body, percentOff: 10 } });
    await expect(400, 'POST', '/api/admin/promotions', { token: root, body: { ...body, amountOffCents: undefined } });
    await expect(400, 'POST', '/api/admin/promotions', { token: root, body: { ...body, priceCents: 1 } });
    const made = await expect(201, 'POST', '/api/admin/promotions', { token: root, body });
    assert.deepEqual([made.code, made.state, made.uses], ['XMAS5', 'running', 0]);
    await expect(409, 'POST', '/api/admin/promotions', { token: root, body });
    await expect(200, 'PUT', `/api/admin/promotions/${made.id}`, { token: root, body: { status: 'paused' } });
    await expect(200, 'PUT', `/api/admin/promotions/${made.id}`, { token: root, body: { status: 'active' } });
    await expect(400, 'PUT', `/api/admin/promotions/${made.id}`, { token: root, body: { amountOffCents: 900 } });
    const { c } = await database.one("SELECT COUNT(*)::int AS c FROM audit_logs WHERE action LIKE 'promotion.%'");
    assert.equal(c, 3);
  });

  await t.test('a card membership costs less once and renews at its own price', async () => {
    const order = await expect(201, 'POST', '/api/membership/orders', { token, body: { level: 'vip', period: 'yearly' } });
    await expect(200, 'POST', `/api/orders/${order.id}/checkout`, { token });
    assert.equal(stripe.sessions.get('cs_test_1').amount_total, 19900);
    // A code on an order whose payment page is open closes that page: it asks for the old price.
    const priced = await expect(200, 'PUT', `/api/orders/${order.id}/code`, { token, body: { code: 'XMAS5' } });
    assert.equal(priced.amountCents, 19400);
    assert.equal(stripe.sessions.get('cs_test_1').status, 'expired');
    await expect(200, 'POST', `/api/orders/${order.id}/checkout`, { token });
    const page = stripe.sessions.get('cs_test_2');
    assert.equal(page.amount_total, 19400);
    const coupon = stripe.calls.find((call) => call.path === '/v1/coupons').params;
    assert.deepEqual([coupon.amount_off, coupon.duration, coupon.max_redemptions, coupon.currency], ['500', 'once', '1', 'usd']);
    const asked = stripe.calls.filter((call) => call.path === '/v1/checkout/sessions').at(-1).params;
    assert.equal(asked['line_items[0][price_data][unit_amount]'], '19900', 'the price it renews at');
    // Asking again gives the same page.
    await expect(200, 'POST', `/api/orders/${order.id}/checkout`, { token });
    assert.equal(stripe.sessions.size, 2);

    await send({
      id: 'cs_test_2', client_reference_id: order.id, payment_status: 'paid', customer: 'cus_1', subscription: 'sub_1', amount_total: 19400,
    }, 'checkout.session.completed');
    await send({ id: 'in_1', subscription: 'sub_1', billing_reason: 'subscription_create', amount_paid: 19400, payment_intent: 'pi_1' }, 'invoice.paid');
    const paid = await orderRow(order.id);
    assert.deepEqual([paid.status, paid.amount_cents, paid.promo_code], ['paid', 19400, 'XMAS5']);
    await send({ id: 'in_2', subscription: 'sub_1', billing_reason: 'subscription_cycle', amount_paid: 19900, payment_intent: 'pi_2' }, 'invoice.paid');
    const renewal = await database.one("SELECT * FROM orders WHERE stripe_invoice_id='in_2'");
    assert.deepEqual([renewal.amount_cents, renewal.promo_id], [19900, null]);
    assert.equal((await database.one("SELECT COUNT(*)::int AS c FROM audit_logs WHERE action LIKE 'payment.%error'")).c, 0, 'no alert about the amount');
  });

  await t.test('coupons in user management', async () => {
    const path = `/api/admin/users/${user.id}/coupons`;
    const before = await expect(200, 'GET', path, { token: root });
    assert.equal(before.invitedBy.email, 'inviter@example.test');
    const given = await expect(201, 'POST', path, { token: root, body: { name: 'Thank you', percentOff: 10 } });
    const gift = given.coupons.find((c) => c.name === 'Thank you');
    assert.equal(gift.state, 'running');
    const after = await expect(200, 'DELETE', `${path}/${gift.id}`, { token: root });
    assert.equal(after.coupons.find((c) => c.id === gift.id).state, 'ended');
    await expect(404, 'DELETE', `${path}/${gift.id}`, { token: root });
    await expect(404, 'POST', '/api/admin/users/usr_none/coupons', { token: root, body: { name: 'x', percentOff: 10 } });
  });

  await t.test('the export has coupons and invitations, without the other person', async () => {
    const data = await expect(200, 'GET', '/api/auth/export', { token });
    assert.deepEqual(data.coupons.map((c) => c.name).sort(), ['New customer', 'Thank you']);
    assert.deepEqual(data.invitations.map((i) => i.kind), ['invited']);
    assert.equal(JSON.stringify(data).includes('inviter@example.test'), false);
    assert.equal(data.orders.find((o) => o.amountCents === 19400).promoCode, 'XMAS5');
  });

  await t.test('removing the account keeps the payment and its code, and nobody can use its coupons', async () => {
    const coupon = await database.one('SELECT id, code FROM promo_codes WHERE user_id=$1 LIMIT 1', [user.id]);
    await database.run("UPDATE orders SET promo_id=$1, promo_code=$2 WHERE stripe_invoice_id='in_2'", [coupon.id, coupon.code]);
    await expect(200, 'POST', '/api/auth/delete-account', { token, body: { currentPassword: PASSWORD } });
    const left = await database.all("SELECT id, user_id, status FROM promo_codes WHERE kind='personal' AND source<>'welcome' OR id=$1", [coupon.id]);
    assert.deepEqual(left, [{ id: coupon.id, user_id: null, status: 'ended' }]);
    assert.equal((await database.one('SELECT COUNT(*)::int AS c FROM referrals')).c, 0);
    assert.equal((await database.one("SELECT COUNT(*)::int AS c FROM orders WHERE promo_code='XMAS5'")).c, 1);
    await expect(404, 'POST', '/api/coupons', { token: inviter.token, body: { code: coupon.code } });
  });
});
