'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
serverRequire('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');
const http = require('node:http');
const test = require('node:test');
const { signPayload } = serverRequire('./domain/stripe');
const { SUPER_ADMIN, startApiServer } = require('./support/apiServer');

const connectionString = process.env.TEST_DATABASE_URL;
const dbTest = connectionString ? test : test.skip;
const PASSWORD = 'quiet-harbour-42';
const SECRET_KEY = 'sk_test_abcdefgh1234';
const WEBHOOK_SECRET = 'whsec_integration_secret';

/** A stand-in for api.stripe.com that remembers what it was asked. */
function fakeStripe() {
  const calls = [];
  let sessions = 0;
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => { body += chunk; });
    req.on('end', () => {
      const params = Object.fromEntries(new URLSearchParams(body));
      calls.push({ method: req.method, path: req.url, params, auth: req.headers.authorization, key: req.headers['idempotency-key'] });
      res.setHeader('Content-Type', 'application/json');
      if (req.url === '/v1/checkout/sessions') {
        sessions += 1;
        return res.end(JSON.stringify({ id: `cs_test_${sessions}`, url: `https://checkout.stripe.test/cs_test_${sessions}`, livemode: false }));
      }
      if (req.url === '/v1/billing_portal/sessions') return res.end(JSON.stringify({ url: 'https://billing.stripe.test/p/1' }));
      if (req.url === '/v1/refunds') return res.end(JSON.stringify({ id: 're_1' }));
      return res.end(JSON.stringify({ object: 'balance', deleted: true }));
    });
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({
    calls, url: `http://127.0.0.1:${server.address().port}`, stop: () => new Promise((done) => server.close(done)),
  })));
}

dbTest('card payments: settings, checkout, webhook, renewal and refund', { timeout: 600000 }, async (t) => {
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
  const register = async (email) => (await expect(201, 'POST', '/api/auth/register', {
    body: { name: 'Card', email, password: PASSWORD },
  })).token;
  const token = await register('card@example.test');
  const user = await database.one("SELECT id FROM users WHERE email='card@example.test'");

  /** Plays Stripe: a signed event. */
  let eventNumber = 0;
  const send = (object, type, { eventId, secret = WEBHOOK_SECRET, at = Math.floor(Date.now() / 1000), header } = {}) => {
    eventNumber += 1;
    const payload = JSON.stringify({ id: eventId || `evt_${eventNumber}`, type, data: { object } });
    return api.call('POST', '/api/stripe/webhook', {
      rawBody: payload, headers: { 'Stripe-Signature': header ?? signPayload(payload, secret, at) },
    });
  };
  const membership = () => expect(200, 'GET', '/api/membership', { token });
  const orderRow = (id) => database.one('SELECT * FROM orders WHERE id=$1', [id]);

  // Nothing is offered until it is set up.
  assert.equal((await expect(200, 'GET', '/api/pricing')).cardPayments, false);
  const first = await expect(201, 'POST', '/api/membership/orders', { token, body: { level: 'vip', period: 'yearly' } });
  await expect(400, 'POST', `/api/orders/${first.id}/checkout`, { token });
  assert.equal((await send({}, 'invoice.paid')).status, 400, 'a webhook with no secret set is refused');

  // Only a super admin sets it, a key must fit its mode, and keys are never sent back.
  await expect(401, 'GET', '/api/admin/stripe');
  await expect(400, 'PUT', '/api/admin/stripe', { token: root, body: { enabled: true, mode: 'test' } });
  await expect(400, 'PUT', '/api/admin/stripe', {
    token: root, body: { enabled: false, mode: 'test', secretKey: 'sk_live_abcdefgh1234' },
  });
  await expect(400, 'PUT', '/api/admin/stripe', { token: root, body: { enabled: false, mode: 'test', extra: 1 } });
  const saved = await expect(200, 'PUT', '/api/admin/stripe', {
    token: root, body: { enabled: true, mode: 'test', secretKey: SECRET_KEY, webhookSecret: WEBHOOK_SECRET },
  });
  assert.deepEqual(
    { ready: saved.ready, hasSecretKey: saved.hasSecretKey, last4: saved.secretKeyLast4, hasWebhookSecret: saved.hasWebhookSecret },
    { ready: true, hasSecretKey: true, last4: '1234', hasWebhookSecret: true },
  );
  const view = await api.call('GET', '/api/admin/stripe', { token: root });
  assert.ok(!JSON.stringify(view.body).includes('abcdefgh') && !JSON.stringify(view.body).includes(WEBHOOK_SECRET));
  const stored = await database.one("SELECT value FROM settings WHERE key='stripe'");
  assert.ok(!JSON.stringify(stored.value).includes('abcdefgh'), 'the key is stored encrypted');
  // Saving again without typing the keys again keeps them.
  assert.equal((await expect(200, 'PUT', '/api/admin/stripe', { token: root, body: { enabled: true, mode: 'test' } })).ready, true);
  assert.equal((await expect(200, 'GET', '/api/pricing')).cardPayments, true);
  await expect(200, 'POST', '/api/admin/stripe/check', { token: root });
  assert.equal(stripe.calls.at(-1).auth, `Bearer ${SECRET_KEY}`);
  assert.equal(
    (await database.one("SELECT COUNT(*)::int AS c FROM audit_logs WHERE action='stripe.settings'")).c, 2,
  );

  // A checkout is for the customer's own order and carries the server's price.
  const other = await register('other-card@example.test');
  await expect(404, 'POST', `/api/orders/${first.id}/checkout`, { token: other });
  const page = await expect(200, 'POST', `/api/orders/${first.id}/checkout`, { token });
  assert.match(page.url, /^https:\/\/checkout\.stripe\.test\/cs_test_1$/);
  const made = stripe.calls.find((call) => call.path === '/v1/checkout/sessions');
  assert.equal(made.params.mode, 'subscription');
  assert.equal(made.params['line_items[0][price_data][unit_amount]'], '14900');
  assert.equal(made.params['line_items[0][price_data][recurring][interval]'], 'year');
  assert.equal(made.params.client_reference_id, first.id);
  assert.equal(made.params.customer_email, 'card@example.test');
  assert.equal((await orderRow(first.id)).stripe_session_id, 'cs_test_1');

  // The webhook trusts only a good, recent signature over the exact bytes.
  const session = {
    id: 'cs_test_1', client_reference_id: first.id, payment_status: 'paid', customer: 'cus_1', subscription: 'sub_1', amount_total: 14900,
  };
  assert.equal((await send(session, 'checkout.session.completed', { header: 'garbage' })).status, 400);
  assert.equal((await send(session, 'checkout.session.completed', { secret: 'whsec_wrong' })).status, 400);
  assert.equal((await send(session, 'checkout.session.completed', { at: Math.floor(Date.now() / 1000) - 3600 })).status, 400);
  assert.equal((await api.call('POST', '/api/stripe/webhook', { rawBody: '{}' })).status, 400);
  assert.equal((await membership()).level, 'normal', 'a refused webhook pays nothing');
  assert.equal((await orderRow(first.id)).status, 'pending');

  // Paid once, however often Stripe repeats the event.
  const done = await Promise.all([
    send(session, 'checkout.session.completed', { eventId: 'evt_pay' }),
    send(session, 'checkout.session.completed', { eventId: 'evt_pay' }),
    send(session, 'checkout.session.completed', { eventId: 'evt_pay_again' }),
  ]);
  assert.ok(done.every((r) => r.status === 200), JSON.stringify(done.map((r) => r.body)));
  assert.equal((await membership()).level, 'vip');
  const paid = await orderRow(first.id);
  assert.equal(paid.status, 'paid');
  assert.equal(paid.channel, 'stripe');
  assert.equal(paid.stripe_subscription_id, 'sub_1');
  assert.equal((await database.one('SELECT COUNT(*)::int AS c FROM memberships WHERE user_id=$1', [user.id])).c, 1);
  assert.equal((await database.one('SELECT stripe_customer_id AS c FROM users WHERE id=$1', [user.id])).c, 'cus_1');

  // A later checkout for the same customer reuses their Stripe customer.
  const second = await expect(201, 'POST', '/api/membership/orders', { token, body: { level: 'advanced', period: 'monthly' } });
  await expect(200, 'POST', `/api/orders/${second.id}/checkout`, { token });
  const again = stripe.calls.filter((call) => call.path === '/v1/checkout/sessions').at(-1);
  assert.equal(again.params.customer, 'cus_1');
  assert.equal(again.params.customer_email, undefined);

  // The first invoice only records the payment; a renewal is a new period and a new paid order.
  const firstInvoice = { id: 'in_1', subscription: 'sub_1', billing_reason: 'subscription_create', payment_intent: 'pi_1', amount_paid: 14900 };
  assert.equal((await send(firstInvoice, 'invoice.paid')).status, 200);
  assert.equal((await orderRow(first.id)).stripe_payment_intent, 'pi_1');
  const lastEnd = async () => (await database.one('SELECT MAX(ends_at) AS e FROM memberships WHERE user_id=$1', [user.id])).e;
  const before = await lastEnd();
  const renewal = { id: 'in_2', subscription: 'sub_1', billing_reason: 'subscription_cycle', payment_intent: 'pi_2', amount_paid: 14900 };
  assert.equal((await send(renewal, 'invoice.paid')).status, 200);
  assert.equal((await send(renewal, 'invoice.paid')).status, 200, 'the same invoice in a new event adds nothing');
  assert.ok((await lastEnd()) > before, 'the renewal queues the next period after the running one');
  assert.equal((await database.one('SELECT COUNT(*)::int AS c FROM memberships WHERE user_id=$1', [user.id])).c, 2);
  const renewalOrder = await database.one("SELECT * FROM orders WHERE stripe_invoice_id='in_2'");
  assert.equal(renewalOrder.status, 'paid');
  assert.equal(renewalOrder.amount_cents, 14900);
  // An unknown subscription is not forgotten: Stripe is told to retry.
  assert.equal((await send({ ...renewal, id: 'in_9', subscription: 'sub_unknown' }, 'invoice.paid')).status, 404);

  // A failed charge and a cancellation tell the customer; they change nothing else.
  assert.equal((await send({ subscription: 'sub_1' }, 'invoice.payment_failed')).status, 200);
  assert.equal((await send({ id: 'sub_1' }, 'customer.subscription.deleted')).status, 200);
  const notices = await expect(200, 'GET', '/api/notifications', { token });
  assert.ok(JSON.stringify(notices).includes('could not charge your card'));
  assert.equal((await membership()).level, 'vip');

  // An admin's refund goes to Stripe first; a refund made at Stripe reaches the order too.
  await expect(200, 'POST', `/api/admin/orders/${first.id}/refund`, { token: root });
  const refund = stripe.calls.find((call) => call.path === '/v1/refunds');
  assert.equal(refund.params.payment_intent, 'pi_1');
  assert.equal(refund.key, `refund:${first.id}`);
  assert.equal((await orderRow(first.id)).status, 'refunded');
  assert.equal((await send({ id: 'ch_2', payment_intent: 'pi_2', refunded: false, amount_refunded: 100 }, 'charge.refunded')).status, 200);
  assert.equal((await orderRow(renewalOrder.id)).status, 'paid', 'a part refund leaves the order paid');
  assert.equal((await send({ id: 'ch_2', payment_intent: 'pi_2', refunded: true }, 'charge.refunded')).status, 200);
  assert.equal((await orderRow(renewalOrder.id)).status, 'refunded');
  assert.equal((await membership()).level, 'normal', 'both periods were refunded');

  // A session that ran out cancels its unpaid order; a dispute only alerts; unknown events are accepted.
  assert.equal((await send({ id: 'cs_test_2' }, 'checkout.session.expired')).status, 200);
  assert.equal((await orderRow(second.id)).status, 'cancelled');
  assert.equal((await send({ payment_intent: 'pi_2', reason: 'fraudulent' }, 'charge.dispute.created')).status, 200);
  assert.equal((await database.one("SELECT COUNT(*)::int AS c FROM audit_logs WHERE action='stripe.dispute'")).c, 1);
  assert.equal((await send({}, 'some.new.event')).status, 200);
  // A payment for an order that is not there is retried by Stripe, not lost.
  const lost = await send({ id: 'cs_nowhere', payment_status: 'paid' }, 'checkout.session.completed', { eventId: 'evt_lost' });
  assert.equal(lost.status, 404);
  assert.equal((await database.one("SELECT processed_at FROM stripe_events WHERE id='evt_lost'")).processed_at, null);

  // The customer portal needs a Stripe customer.
  assert.equal((await expect(200, 'POST', '/api/membership/portal', { token })).url, 'https://billing.stripe.test/p/1');
  await expect(400, 'POST', '/api/membership/portal', { token: other });
});

dbTest('a one-time card payment pays a report, and small amounts and a switched-off Stripe are refused', { timeout: 600000 }, async (t) => {
  const stripe = await fakeStripe();
  t.after(() => stripe.stop());
  const api = await startApiServer(connectionString, { env: { STRIPE_API_BASE: stripe.url } });
  t.after(() => api.stop());
  async function expect(status, method, route, options) {
    const response = await api.call(method, route, options);
    assert.equal(response.status, status, `${method} ${route}: ${JSON.stringify(response.body)}`);
    return response.body.data === undefined ? response.body : response.body.data;
  }
  const root = (await expect(200, 'POST', '/api/admin/login', { body: SUPER_ADMIN })).token;
  const token = (await expect(201, 'POST', '/api/auth/register', {
    body: { name: 'Card', email: 'one@example.test', password: PASSWORD },
  })).token;
  await expect(200, 'PUT', '/api/admin/stripe', {
    token: root, body: { enabled: true, mode: 'test', secretKey: SECRET_KEY, webhookSecret: WEBHOOK_SECRET },
  });
  const reading = (await expect(201, 'POST', '/api/readings', { token, body: { type: 'holy_triangle' } })).id;
  const order = await expect(201, 'POST', '/api/orders', { token, body: { readingId: reading, tier: 'deep_insights' } });
  await expect(200, 'POST', `/api/orders/${order.id}/checkout`, { token });
  const made = stripe.calls.find((call) => call.path === '/v1/checkout/sessions');
  assert.equal(made.params.mode, 'payment');
  assert.equal(made.params['payment_intent_data[metadata][order_id]'], order.id);
  assert.equal(made.params['line_items[0][price_data][unit_amount]'], String(order.amountCents));

  const payload = JSON.stringify({
    id: 'evt_one', type: 'checkout.session.completed',
    data: { object: { id: 'cs_test_1', client_reference_id: order.id, payment_status: 'paid', payment_intent: 'pi_one', amount_total: order.amountCents } },
  });
  await expect(200, 'POST', '/api/stripe/webhook', {
    rawBody: payload, headers: { 'Stripe-Signature': signPayload(payload, WEBHOOK_SECRET, Math.floor(Date.now() / 1000)) },
  });
  const rows = await api.database.one('SELECT status, channel, stripe_payment_intent FROM orders WHERE id=$1', [order.id]);
  assert.deepEqual({ ...rows }, { status: 'paid', channel: 'stripe', stripe_payment_intent: 'pi_one' });

  // A free-of-charge Stripe: switched off, no new card payments; the webhook still works.
  await expect(200, 'PUT', '/api/admin/stripe', { token: root, body: { enabled: false, mode: 'test' } });
  assert.equal((await expect(200, 'GET', '/api/pricing')).cardPayments, false);
  const reading2 = (await expect(201, 'POST', '/api/readings', { token, body: { type: 'holy_triangle' } })).id;
  const order2 = await expect(201, 'POST', '/api/orders', { token, body: { readingId: reading2, tier: 'deep_insights' } });
  await expect(400, 'POST', `/api/orders/${order2.id}/checkout`, { token });
  // And an order below Stripe's minimum cannot go by card.
  await expect(200, 'PUT', '/api/admin/stripe', { token: root, body: { enabled: true, mode: 'test' } });
  await api.database.run('UPDATE orders SET amount_cents=30 WHERE id=$1', [order2.id]);
  await expect(400, 'POST', `/api/orders/${order2.id}/checkout`, { token });
});

dbTest('deleting an account removes its Stripe customer first, and keeps the account if that fails', { timeout: 600000 }, async (t) => {
  const stripe = await fakeStripe();
  t.after(() => stripe.stop());
  const api = await startApiServer(connectionString, { env: { STRIPE_API_BASE: stripe.url } });
  t.after(() => api.stop());
  async function expect(status, method, route, options) {
    const response = await api.call(method, route, options);
    assert.equal(response.status, status, `${method} ${route}: ${JSON.stringify(response.body)}`);
    return response.body.data === undefined ? response.body : response.body.data;
  }
  const root = (await expect(200, 'POST', '/api/admin/login', { body: SUPER_ADMIN })).token;
  const registered = await expect(201, 'POST', '/api/auth/register', {
    body: { name: 'Gone', email: 'gone@example.test', password: PASSWORD },
  });
  const { token } = registered;
  await api.database.run("UPDATE users SET stripe_customer_id='cus_gone' WHERE id=$1", [registered.user.id]);
  assert.equal((await expect(200, 'GET', '/api/auth/export', { token })).cardCustomer, 'cus_gone');

  // No keys: Stripe cannot be told, so the account stays.
  await expect(409, 'POST', '/api/auth/delete-account', { token, body: { currentPassword: PASSWORD } });
  await expect(200, 'PUT', '/api/admin/stripe', {
    token: root, body: { enabled: true, mode: 'test', secretKey: SECRET_KEY, webhookSecret: WEBHOOK_SECRET },
  });
  await expect(200, 'POST', '/api/auth/delete-account', { token, body: { currentPassword: PASSWORD } });
  const removal = stripe.calls.find((call) => call.method === 'DELETE');
  assert.equal(removal.path, '/v1/customers/cus_gone');
  assert.equal(await api.database.one('SELECT id FROM users WHERE id=$1', [registered.user.id]), null);
});
