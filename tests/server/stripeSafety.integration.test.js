'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
serverRequire('dotenv').config({ quiet: true });

// Nobody pays twice without us knowing, a refund stops the renewals, and one
// account does not end up with two subscriptions.
const assert = require('node:assert/strict');
const test = require('node:test');
const { signPayload } = serverRequire('./domain/stripe');
const { SUPER_ADMIN, startApiServer } = require('./support/apiServer');
const { fakeStripe } = require('./support/fakeStripe');

const connectionString = process.env.TEST_DATABASE_URL;
const dbTest = connectionString ? test : test.skip;
const WEBHOOK_SECRET = 'whsec_safety_secret';

/** One server with Stripe on, shared by the subtests; each uses its own customer. */
dbTest('card payment safety', { timeout: 600000 }, async (t) => {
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
  await expect(200, 'PUT', '/api/admin/stripe', {
    token: root, body: { enabled: true, mode: 'test', secretKey: 'sk_test_abcdefgh1234', webhookSecret: WEBHOOK_SECRET },
  });

  await expect(200, 'PUT', '/api/admin/settings', {
    token: root,
    body: {
      currentPassword: SUPER_ADMIN.password, paymentMethods: [{ id: 'qr1', name: 'Test QR', enabled: true, qrImage: 'data:image/png;base64,iVBORw0KGgo=', order: 1 }],
    },
  });

  let people = 0;
  async function customer() {
    people += 1;
    // Each customer has an address of their own, because requests are limited per address.
    const headers = { 'X-Forwarded-For': `198.51.100.${people}` };
    const made = await expect(201, 'POST', '/api/auth/register', {
      body: { name: 'Card', email: `safety${people}@example.test`, password: 'quiet-harbour-42' },
      headers,
    });
    // Test mode takes cards only from named accounts.
    await database.run(
      "UPDATE settings SET value=jsonb_set(value,'{testUserIds}',COALESCE(value->'testUserIds','[]')||to_jsonb($1::text)) WHERE key='stripe'", [made.user.id],
    );
    return { token: made.token, id: made.user.id, headers };
  }
  let events = 0;
  function send(type, object) {
    events += 1;
    const payload = JSON.stringify({ id: `evt_s${events}`, type, data: { object } });
    return expect(200, 'POST', '/api/stripe/webhook', {
      rawBody: payload, headers: { 'Stripe-Signature': signPayload(payload, WEBHOOK_SECRET, Math.floor(Date.now() / 1000)) },
    });
  }
  const orderRow = (id) => database.one('SELECT * FROM orders WHERE id=$1', [id]);
  const alertsFor = async (action, target) => (await database.all(
    'SELECT meta FROM audit_logs WHERE action=$1 AND target=$2', [action, target],
  )).map((row) => (typeof row.meta === 'string' ? JSON.parse(row.meta) : row.meta));
  const sessionOf = (url) => url.split('/').at(-1);
  const checkout = async (order, who) => sessionOf((await expect(200, 'POST', `/api/orders/${order.id}/checkout`, { token: who.token, headers: who.headers })).url);
  const cancels = (id) => stripe.calls.filter((call) => call.method === 'DELETE' && call.path === `/v1/subscriptions/${id}`).length;

  async function reportOrder(who) {
    const reading = await expect(201, 'POST', '/api/readings', { token: who.token, headers: who.headers, body: { type: 'holy_triangle' } });
    return expect(201, 'POST', '/api/orders', { token: who.token, headers: who.headers, body: { readingId: reading.id, tier: 'deep_insights' } });
  }
  const membershipOrder = (who, level = 'vip', period = 'yearly') => expect(201, 'POST', '/api/membership/orders', {
    token: who.token, headers: who.headers, body: { level, period },
  });
  const paidSession = (order, id, extra) => ({
    id, client_reference_id: order.id, payment_status: 'paid', amount_total: order.amountCents, ...extra,
  });
  async function subscribed(name, level, period, who = null) {
    who ||= await customer();
    const order = await membershipOrder(who, level, period);
    const session = await checkout(order, who);
    stripe.sessions.get(session).status = 'complete';
    stripe.subscribe(`sub_${name}`, `cus_${name}`);
    await send('checkout.session.completed', paidSession(order, session, { customer: `cus_${name}`, subscription: `sub_${name}` }));
    await send('invoice.paid', {
      id: `in_${name}`, subscription: `sub_${name}`, billing_reason: 'subscription_create', payment_intent: `pi_${name}`, amount_paid: order.amountCents,
    });
    return { who, order };
  }

  await t.test('asking for the payment page again gives the same page while it is open', async () => {
    const who = await customer();
    const order = await reportOrder(who);
    const first = await checkout(order, who);
    // As if a later minute, which used to make a second payable page.
    const made = stripe.calls.filter((call) => call.method === 'POST' && call.path === '/v1/checkout/sessions').length;
    assert.equal(await checkout(order, who), first);
    assert.equal(stripe.calls.filter((call) => call.method === 'POST' && call.path === '/v1/checkout/sessions').length, made);
  });

  await t.test('a page made for an old price is closed before a new one opens', async () => {
    const who = await customer();
    const order = await reportOrder(who);
    const first = await checkout(order, who);
    await database.run('UPDATE orders SET amount_cents=777 WHERE id=$1', [order.id]);
    const second = await checkout(order, who);
    assert.notEqual(second, first);
    assert.equal(stripe.sessions.get(first).status, 'expired');
    assert.equal((await orderRow(order.id)).stripe_session_id, second);
    // Stripe reports the closed page; the order, now on another page, stays payable.
    await send('checkout.session.expired', { id: first });
    assert.equal((await orderRow(order.id)).status, 'pending');
  });

  await t.test('if the old page cannot be closed no second one is opened', async () => {
    const who = await customer();
    const order = await reportOrder(who);
    const first = await checkout(order, who);
    await database.run('UPDATE orders SET amount_cents=777 WHERE id=$1', [order.id]);
    stripe.failing.add(`POST /v1/checkout/sessions/${first}/expire`);
    await expect(502, 'POST', `/api/orders/${order.id}/checkout`, { token: who.token });
    assert.equal((await orderRow(order.id)).stripe_session_id, first);
  });

  await t.test('a page that was just paid is not followed by another', async () => {
    const who = await customer();
    const order = await reportOrder(who);
    const first = await checkout(order, who);
    Object.assign(stripe.sessions.get(first), { status: 'complete', payment_status: 'paid' });
    await expect(409, 'POST', `/api/orders/${order.id}/checkout`, { token: who.token });
  });

  await t.test('a bank payment that failed later lets the order be paid again', async () => {
    const who = await customer();
    const order = await reportOrder(who);
    const first = await checkout(order, who);
    Object.assign(stripe.sessions.get(first), { status: 'complete' });
    await expect(409, 'POST', `/api/orders/${order.id}/checkout`, { token: who.token });
    await send('checkout.session.async_payment_failed', { id: first });
    // The same minute would repeat the same idempotent request.
    await database.run('UPDATE orders SET amount_cents=778 WHERE id=$1', [order.id]);
    assert.notEqual(await checkout(order, who), first);
  });

  await t.test('two requests together open one page', async () => {
    const who = await customer();
    const order = await reportOrder(who);
    const both = await Promise.all([1, 2].map(() => api.call('POST', `/api/orders/${order.id}/checkout`, { token: who.token })));
    const urls = both.filter((r) => r.status === 200).map((r) => sessionOf(r.body.data.url));
    assert.ok(urls.length > 0);
    assert.deepEqual([...new Set(urls)], [(await orderRow(order.id)).stripe_session_id]);
  });

  const submitQr = (order, who) => api.call('POST', `/api/orders/${order.id}/submit-payment`, {
    token: who.token, headers: who.headers, body: { paymentMethodId: 'qr1' },
  });

  await t.test('submitting a QR payment closes the open card page', async () => {
    const who = await customer();
    const order = await reportOrder(who);
    const page = await checkout(order, who);
    const submitted = await submitQr(order, who);
    assert.equal(submitted.status, 200, JSON.stringify(submitted.body));
    assert.equal(stripe.sessions.get(page).status, 'expired');
    // Stripe reports the closed page; the submitted payment still waits for an admin.
    await send('checkout.session.expired', { id: page });
    const row = await orderRow(order.id);
    assert.equal(row.status, 'deep_insights_tobepaid');
    assert.equal(row.channel, 'qr:qr1');
    assert.equal(row.stripe_session_id, null);
  });

  await t.test('a QR payment is refused while a card payment is being confirmed', async () => {
    const who = await customer();
    const order = await reportOrder(who);
    const page = await checkout(order, who);
    Object.assign(stripe.sessions.get(page), { status: 'complete', payment_status: 'paid' });
    const refused = await submitQr(order, who);
    assert.equal(refused.status, 409, JSON.stringify(refused.body));
    assert.match(refused.body.error, /being confirmed/);
    assert.equal((await orderRow(order.id)).status, 'pending');
    await send('checkout.session.completed', paidSession(order, page, { payment_intent: `pi_${page}` }));
    assert.equal((await orderRow(order.id)).status, 'paid');
  });

  await t.test('a QR payment is still taken when Stripe cannot close the page', async () => {
    const who = await customer();
    const order = await reportOrder(who);
    const page = await checkout(order, who);
    stripe.failing.add(`POST /v1/checkout/sessions/${page}/expire`);
    const submitted = await submitQr(order, who);
    stripe.failing.clear();
    assert.equal(submitted.status, 200, JSON.stringify(submitted.body));
    const row = await orderRow(order.id);
    assert.equal(row.status, 'deep_insights_tobepaid');
    assert.equal(row.stripe_session_id, page, 'the page is still known to belong to this order');
    // The card is charged after all, before an admin looked for the other payment.
    await send('checkout.session.completed', paidSession(order, page, { payment_intent: `pi_${page}` }));
    assert.equal((await orderRow(order.id)).status, 'paid');
    const alerts = await alertsFor('payment.both_ways.error', order.id);
    assert.equal(alerts.length, 1, 'somebody has to look for the QR payment');
  });

  await t.test('a card page opened while a QR payment is submitted stops it', async () => {
    const who = await customer();
    const order = await reportOrder(who);
    const page = await checkout(order, who);
    let second;
    stripe.meanwhile.set(`POST /v1/checkout/sessions/${page}/expire`, async () => {
      // Another amount, or the same minute would give the same page.
      await database.run('UPDATE orders SET amount_cents=779 WHERE id=$1', [order.id]);
      second = await checkout(order, who);
    });
    const refused = await submitQr(order, who);
    stripe.meanwhile.clear();
    assert.equal(refused.status, 409, JSON.stringify(refused.body));
    const row = await orderRow(order.id);
    assert.equal(row.status, 'pending');
    assert.equal(row.stripe_session_id, second);
    assert.equal((await submitQr(order, who)).status, 200);
    assert.equal(stripe.sessions.get(second).status, 'expired');
  });

  await t.test('a second payment of one order keeps the first ids and raises an alert', async () => {
    const who = await customer();
    const order = await reportOrder(who);
    await send('checkout.session.completed', paidSession(order, 'cs_a', { payment_intent: 'pi_a' }));
    await send('checkout.session.completed', paidSession(order, 'cs_a', { payment_intent: 'pi_a' }));
    assert.equal((await alertsFor('payment.duplicate.error', order.id)).length, 0, 'a repeat of the same payment is no alert');
    await send('checkout.session.completed', paidSession(order, 'cs_b', { payment_intent: 'pi_b' }));
    const row = await orderRow(order.id);
    assert.equal(row.status, 'paid');
    assert.equal(row.stripe_payment_intent, 'pi_a');
    const alerts = await alertsFor('payment.duplicate.error', order.id);
    assert.equal(alerts.length, 1);
    assert.equal(alerts[0].paymentIntent, 'pi_b');
  });

  await t.test('a card payment of an order already paid by QR code raises an alert', async () => {
    const who = await customer();
    const order = await reportOrder(who);
    await database.run("UPDATE orders SET status='paid', channel='qr:pm_1' WHERE id=$1", [order.id]);
    await send('checkout.session.completed', paidSession(order, 'cs_q', { payment_intent: 'pi_q' }));
    assert.equal((await alertsFor('payment.duplicate.error', order.id)).length, 1);
    assert.equal((await orderRow(order.id)).stripe_payment_intent, null);
  });

  await t.test('a second subscription for one order is stopped and grants nothing', async () => {
    const { who, order } = await subscribed('dup');
    stripe.subscribe('sub_dup2', 'cus_dup2');
    const invoice = { id: 'in_dup2', subscription: 'sub_dup2', payment_intent: 'pi_dup2', amount_paid: 19900, subscription_details: { metadata: { order_id: order.id } } };
    await send('invoice.paid', { ...invoice, billing_reason: 'subscription_create' });
    await send('checkout.session.completed', paidSession(order, 'cs_dup2', { customer: 'cus_dup2', subscription: 'sub_dup2' }));
    const row = await orderRow(order.id);
    assert.equal(row.stripe_subscription_id, 'sub_dup');
    assert.equal(row.stripe_payment_intent, 'pi_dup');
    assert.equal(stripe.subscriptions.get('sub_dup2').status, 'canceled');
    assert.equal(stripe.subscriptions.get('sub_dup').status, 'active');
    assert.equal((await alertsFor('payment.duplicate.error', order.id)).length, 1);
    await send('invoice.paid', { ...invoice, id: 'in_dup3', billing_reason: 'subscription_cycle' });
    assert.equal((await database.one('SELECT COUNT(*)::int AS c FROM memberships WHERE user_id=$1', [who.id])).c, 1);
  });

  await t.test('money for a cancelled order is recorded, not only emailed', async () => {
    const who = await customer();
    const order = await reportOrder(who);
    await database.run("UPDATE orders SET status='cancelled' WHERE id=$1", [order.id]);
    await send('checkout.session.completed', paidSession(order, 'cs_c', { payment_intent: 'pi_c' }));
    const [alert] = await alertsFor('payment.unexpected.error', order.id);
    assert.equal(alert.paymentIntent, 'pi_c');
    assert.equal((await orderRow(order.id)).status, 'cancelled');
  });

  await t.test('a different amount and a part refund are recorded', async () => {
    const who = await customer();
    const order = await reportOrder(who);
    await send('checkout.session.completed', { ...paidSession(order, 'cs_d', { payment_intent: 'pi_d' }), amount_total: 1 });
    assert.equal((await alertsFor('payment.amount.error', order.id)).length, 1);
    await send('charge.refunded', { payment_intent: 'pi_d', refunded: false, amount_refunded: 100 });
    assert.equal((await alertsFor('payment.partial_refund.error', order.id)).length, 1);
  });

  await t.test('an admin refund of a membership stops its subscription', async () => {
    const { order } = await subscribed('refund');
    await expect(200, 'POST', `/api/admin/orders/${order.id}/refund`, { token: root });
    assert.equal(stripe.subscriptions.get('sub_refund').status, 'canceled');
    assert.equal((await orderRow(order.id)).status, 'refunded');
  });

  await t.test('a refund that Stripe reports before it answers is still a success', async () => {
    const { order } = await subscribed('early');
    const { stripe_payment_intent: intent } = await orderRow(order.id);
    stripe.meanwhile.set('POST /v1/refunds', () => send('charge.refunded', { payment_intent: intent, refunded: true }));
    const answer = await expect(200, 'POST', `/api/admin/orders/${order.id}/refund`, { token: root });
    stripe.meanwhile.clear();
    assert.equal(answer.refunded, true);
    assert.equal(answer.order.status, 'refunded');
    const { c } = await database.one("SELECT COUNT(*)::int AS c FROM audit_logs WHERE action='payment.refund' AND target=$1", [order.id]);
    assert.equal(c, 1, 'recorded once');
  });

  await t.test('a refund changes nothing while the subscription cannot be stopped, and can be tried again', async () => {
    const { order } = await subscribed('stuck');
    const refunds = () => stripe.calls.filter((call) => call.path === '/v1/refunds').length;
    const before = refunds();
    stripe.failing.add('DELETE /v1/subscriptions/sub_stuck');
    await expect(502, 'POST', `/api/admin/orders/${order.id}/refund`, { token: root });
    assert.equal(refunds(), before, 'no money moved');
    assert.equal((await orderRow(order.id)).status, 'paid');
    stripe.failing.clear();
    await expect(200, 'POST', `/api/admin/orders/${order.id}/refund`, { token: root });
    assert.equal(stripe.subscriptions.get('sub_stuck').status, 'canceled');
  });

  await t.test('a refund made at Stripe stops the subscription too, on a retry if need be', async () => {
    const { order } = await subscribed('away');
    stripe.failing.add('DELETE /v1/subscriptions/sub_away');
    const payload = JSON.stringify({ id: 'evt_away', type: 'charge.refunded', data: { object: { payment_intent: 'pi_away', refunded: true } } });
    const deliver = () => api.call('POST', '/api/stripe/webhook', {
      rawBody: payload, headers: { 'Stripe-Signature': signPayload(payload, WEBHOOK_SECRET, Math.floor(Date.now() / 1000)) },
    });
    assert.equal((await deliver()).status, 502, 'Stripe is asked to send it again');
    assert.equal((await orderRow(order.id)).status, 'refunded');
    assert.equal((await alertsFor('payment.subscription.error', order.id)).length, 1);
    stripe.failing.clear();
    assert.equal((await deliver()).status, 200);
    assert.equal(stripe.subscriptions.get('sub_away').status, 'canceled');
    assert.equal(cancels('sub_away'), 2);
  });

  await t.test('a renewing subscriber cannot start another subscription until it is cancelled', async () => {
    const who = await customer();
    // Ordered before the subscription began: afterwards no plan can be ordered.
    const next = await membershipOrder(who);
    await subscribed('one', 'advanced', 'monthly', who);
    const refused = await api.call('POST', `/api/orders/${next.id}/checkout`, { token: who.token });
    assert.equal(refused.status, 409);
    assert.match(refused.body.error, /already have a card subscription/);
    // A single report is still paid by card.
    await checkout(await reportOrder(who), who);
    stripe.subscriptions.get('sub_one').cancel_at_period_end = true;
    await checkout(next, who);
  });

  await t.test('opening the page of another plan closes the first one', async () => {
    const who = await customer();
    const yearly = await membershipOrder(who);
    const monthly = await membershipOrder(who, 'advanced', 'monthly');
    const report = await reportOrder(who);
    const reportPage = await checkout(report, who);
    const first = await checkout(yearly, who);
    const second = await checkout(monthly, who);
    assert.equal(stripe.sessions.get(first).status, 'expired');
    assert.equal(stripe.sessions.get(second).status, 'open');
    assert.equal(stripe.sessions.get(reportPage).status, 'open', 'a report is another purchase');
    // Stripe reports the closed page; the first plan can still be chosen again.
    await send('checkout.session.expired', { id: first });
    const row = await orderRow(yearly.id);
    assert.equal(row.status, 'pending');
    assert.equal(row.stripe_session_id, null);
    // Back to it within the same minute: a page that works, not the closed one again.
    const third = await checkout(yearly, who);
    assert.notEqual(third, first);
    assert.equal(stripe.sessions.get(third).status, 'open');
    assert.equal(stripe.sessions.get(second).status, 'expired');
  });

  await t.test('no page opens for a plan while another was just paid or cannot be closed', async () => {
    const who = await customer();
    const yearly = await membershipOrder(who);
    const monthly = await membershipOrder(who, 'advanced', 'monthly');
    const first = await checkout(yearly, who);
    const open = () => api.call('POST', `/api/orders/${monthly.id}/checkout`, { token: who.token, headers: who.headers });
    stripe.failing.add(`POST /v1/checkout/sessions/${first}/expire`);
    assert.equal((await open()).status, 502);
    stripe.failing.clear();
    Object.assign(stripe.sessions.get(first), { status: 'complete', payment_status: 'paid' });
    const refused = await open();
    assert.equal(refused.status, 409, JSON.stringify(refused.body));
    assert.match(refused.body.error, /another membership/);
    assert.equal((await orderRow(monthly.id)).stripe_session_id, null);
  });

  await t.test('of two plans opened at the same moment at most one page stays open', async () => {
    const who = await customer();
    const yearly = await membershipOrder(who);
    const monthly = await membershipOrder(who, 'advanced', 'monthly');
    let other;
    stripe.meanwhile.set('POST /v1/checkout/sessions', async () => {
      stripe.meanwhile.clear();
      other = await checkout(monthly, who);
    });
    const refused = await api.call('POST', `/api/orders/${yearly.id}/checkout`, { token: who.token, headers: who.headers });
    assert.equal(refused.status, 409, JSON.stringify(refused.body));
    assert.equal(stripe.sessions.get(other).status, 'open');
    assert.equal(stripe.sessions.get(`cs_test_${stripe.sessions.size}`).status, 'expired');
    assert.equal((await orderRow(yearly.id)).stripe_session_id, null);
  });

  await t.test('a membership paid by QR code closes the card page of another plan', async () => {
    const who = await customer();
    const yearly = await membershipOrder(who);
    const monthly = await membershipOrder(who, 'advanced', 'monthly');
    const report = await reportOrder(who);
    const page = await checkout(yearly, who);
    const reportPage = await checkout(report, who);
    const submitted = await submitQr(monthly, who);
    assert.equal(submitted.status, 200, JSON.stringify(submitted.body));
    assert.equal(stripe.sessions.get(page).status, 'expired');
    assert.equal((await orderRow(yearly.id)).stripe_session_id, null);
    assert.equal(stripe.sessions.get(reportPage).status, 'open', 'a report is something else');
  });

  await t.test('no card page opens for a membership while a QR payment for another is checked', async () => {
    const who = await customer();
    const yearly = await membershipOrder(who);
    const monthly = await membershipOrder(who, 'advanced', 'monthly');
    assert.equal((await submitQr(monthly, who)).status, 200);
    const refused = await api.call('POST', `/api/orders/${yearly.id}/checkout`, { token: who.token, headers: who.headers });
    assert.equal(refused.status, 409, JSON.stringify(refused.body));
    assert.match(refused.body.error, /being checked/);
    assert.equal((await orderRow(yearly.id)).stripe_session_id, null);
    await checkout(await reportOrder(who), who);
    // An admin did not find the money: the card can be used again.
    await expect(200, 'POST', `/api/admin/orders/${monthly.id}/reject-payment`, { token: root, body: { reason: 'Not found' } });
    await checkout(yearly, who);
  });

  await t.test('a QR payment submitted while a card page opens for another plan closes that page', async () => {
    const who = await customer();
    const yearly = await membershipOrder(who);
    const monthly = await membershipOrder(who, 'advanced', 'monthly');
    stripe.meanwhile.set('POST /v1/checkout/sessions', async () => {
      stripe.meanwhile.clear();
      assert.equal((await submitQr(monthly, who)).status, 200);
    });
    const refused = await api.call('POST', `/api/orders/${yearly.id}/checkout`, { token: who.token, headers: who.headers });
    assert.equal(refused.status, 409, JSON.stringify(refused.body));
    assert.equal(stripe.sessions.get(`cs_test_${stripe.sessions.size}`).status, 'expired');
    assert.equal((await orderRow(yearly.id)).stripe_session_id, null);
  });

  await t.test('a card page of another plan that cannot be closed and is paid raises an alert', async () => {
    const who = await customer();
    const yearly = await membershipOrder(who);
    const monthly = await membershipOrder(who, 'advanced', 'monthly');
    const page = await checkout(yearly, who);
    stripe.failing.add(`POST /v1/checkout/sessions/${page}/expire`);
    const submitted = await submitQr(monthly, who);
    stripe.failing.clear();
    assert.equal(submitted.status, 200, 'the money may already be on its way');
    stripe.subscribe('sub_mixed', 'cus_mixed');
    await send('checkout.session.completed', paidSession(yearly, page, { customer: 'cus_mixed', subscription: 'sub_mixed' }));
    assert.equal((await orderRow(yearly.id)).status, 'paid');
    const alerts = await alertsFor('payment.two_memberships.error', yearly.id);
    assert.equal(alerts.length, 1);
    assert.equal(alerts[0].submittedOrderId, monthly.id);
  });

  const orderPlan = (who, level, period) => api.call('POST', '/api/membership/orders', {
    token: who.token, headers: who.headers, body: { level, period },
  });
  const memberships = (order) => alertsFor('payment.two_memberships.error', order.id);

  await t.test('no other plan is ordered while a QR payment for one is checked', async () => {
    const who = await customer();
    const yearly = await membershipOrder(who);
    assert.equal((await submitQr(yearly, who)).status, 200);
    assert.equal((await memberships(yearly)).length, 0, 'one membership is nothing to look at');
    const refused = await orderPlan(who, 'advanced', 'monthly');
    assert.equal(refused.status, 409, JSON.stringify(refused.body));
    assert.match(refused.body.error, /being checked/);
    const same = await orderPlan(who, 'vip', 'yearly');
    assert.equal(same.status, 200, 'the submitted order itself is still found');
    assert.equal(same.body.data.id, yearly.id);
    await expect(200, 'POST', `/api/admin/orders/${yearly.id}/verify-payment`, { token: root });
    assert.equal((await orderPlan(who, 'advanced', 'monthly')).status, 201);
  });

  await t.test('QR payments for two plans are both taken, and an admin is told', async () => {
    const who = await customer();
    const yearly = await membershipOrder(who);
    const monthly = await membershipOrder(who, 'advanced', 'monthly');
    assert.equal((await submitQr(yearly, who)).status, 200);
    assert.equal((await submitQr(monthly, who)).status, 200, 'the money may already be on its way');
    const alerts = await memberships(monthly);
    assert.equal(alerts.length, 1);
    assert.equal(alerts[0].submittedOrderId, yearly.id);
    assert.equal((await memberships(yearly)).length, 0);
  });

  await t.test('no plan is ordered while a card subscription renews', async () => {
    const { who } = await subscribed('renews');
    const refused = await orderPlan(who, 'advanced', 'monthly');
    assert.equal(refused.status, 409, JSON.stringify(refused.body));
    assert.match(refused.body.error, /already have a card subscription/);
    stripe.failing.add('GET /v1/subscriptions');
    const unknown = await orderPlan(who, 'advanced', 'monthly');
    stripe.failing.clear();
    assert.equal(unknown.status, 201, 'paying by QR code does not wait for Stripe');
  });

  await t.test('a QR payment beside a subscription that renews is taken, and an admin is told', async () => {
    const who = await customer();
    const monthly = await membershipOrder(who, 'advanced', 'monthly');
    const yearly = await membershipOrder(who);
    stripe.subscribe('sub_beside', 'cus_beside');
    await send('checkout.session.completed', paidSession(yearly, 'cs_beside', { customer: 'cus_beside', subscription: 'sub_beside' }));
    assert.equal((await submitQr(monthly, who)).status, 200);
    const alerts = await memberships(monthly);
    assert.equal(alerts.length, 1);
    assert.deepEqual(alerts[0].subscriptions, ['sub_beside']);
  });

  await t.test('a QR payment is taken when Stripe cannot say whether a subscription renews', async () => {
    const who = await customer();
    const monthly = await membershipOrder(who, 'advanced', 'monthly');
    const yearly = await membershipOrder(who);
    stripe.subscribe('sub_silent', 'cus_silent');
    await send('checkout.session.completed', paidSession(yearly, 'cs_silent', { customer: 'cus_silent', subscription: 'sub_silent' }));
    stripe.failing.add('GET /v1/subscriptions');
    const submitted = await submitQr(monthly, who);
    stripe.failing.clear();
    assert.equal(submitted.status, 200, JSON.stringify(submitted.body));
    assert.equal((await orderRow(monthly.id)).status, 'membership_tobepaid');
  });

  await t.test('two subscriptions paid from pages opened side by side raise an alert', async () => {
    const who = await customer();
    const yearly = await membershipOrder(who);
    const monthly = await membershipOrder(who, 'advanced', 'monthly');
    stripe.subscribe('sub_side1', 'cus_side1');
    stripe.subscribe('sub_side2', 'cus_side2');
    await send('checkout.session.completed', paidSession(yearly, 'cs_side1', { customer: 'cus_side1', subscription: 'sub_side1' }));
    assert.equal((await alertsFor('payment.two_subscriptions.error', yearly.id)).length, 0);
    await send('checkout.session.completed', paidSession(monthly, 'cs_side2', { customer: 'cus_side2', subscription: 'sub_side2' }));
    assert.equal((await alertsFor('payment.two_subscriptions.error', monthly.id)).length, 1);
    assert.equal((await orderRow(monthly.id)).status, 'paid', 'what was paid for is still given');
  });

  // Deleting what an open payment page belongs to: the page closes first, or nothing is deleted.
  const deletions = {
    'a customer deletes the reading': {
      make: reportOrder, remove: async (who, order) => api.call('DELETE', `/api/readings/${(await orderRow(order.id)).reading_id}`, { token: who.token }),
    },
    'a customer deletes the account': {
      make: (who) => membershipOrder(who), remove: (who) => api.call('POST', '/api/auth/delete-account', { token: who.token, body: { currentPassword: 'quiet-harbour-42' } }),
    },
    'an admin deletes the account': {
      make: (who) => membershipOrder(who), remove: (who) => api.call('DELETE', `/api/admin/users/${who.id}`, { token: root }),
    },
  };
  for (const [what, { make, remove }] of Object.entries(deletions)) {
    await t.test(`${what}: the open payment page is closed`, async () => {
      const who = await customer();
      const order = await make(who);
      const page = await checkout(order, who);
      const removed = await remove(who, order);
      assert.equal(removed.status, 200, JSON.stringify(removed.body));
      assert.equal(stripe.sessions.get(page).status, 'expired');
    });
    await t.test(`${what}: refused while the page cannot be closed or was just paid`, async () => {
      const who = await customer();
      const order = await make(who);
      const page = await checkout(order, who);
      stripe.failing.add(`POST /v1/checkout/sessions/${page}/expire`);
      assert.equal((await remove(who, order)).status, 502);
      stripe.failing.clear();
      Object.assign(stripe.sessions.get(page), { status: 'complete', payment_status: 'paid' });
      const refused = await remove(who, order);
      assert.equal(refused.status, 409, JSON.stringify(refused.body));
      assert.match(refused.body.error, /being confirmed/);
      assert.equal((await orderRow(order.id)).stripe_session_id, page, 'the order still waits for this payment');
      await send('checkout.session.completed', paidSession(order, page, { payment_intent: `pi_${page}` }));
      assert.equal((await orderRow(order.id)).status, 'paid');
    });
  }

  await t.test('a live payment page that these keys cannot reach stops the deletion', async () => {
    const who = await customer();
    const order = await reportOrder(who);
    await checkout(order, who);
    await database.run('UPDATE orders SET livemode=true WHERE id=$1', [order.id]);
    const { reading_id: readingId } = await orderRow(order.id);
    assert.equal((await api.call('DELETE', `/api/readings/${readingId}`, { token: who.token })).status, 409);
  });

  await t.test('a payment page opened while the reading is deleted cannot be used', async () => {
    const who = await customer();
    const order = await reportOrder(who);
    const { reading_id: readingId } = await orderRow(order.id);
    stripe.meanwhile.set('POST /v1/checkout/sessions', () => expect(200, 'DELETE', `/api/readings/${readingId}`, { token: who.token }));
    await expect(409, 'POST', `/api/orders/${order.id}/checkout`, { token: who.token });
    stripe.meanwhile.clear();
    assert.equal([...stripe.sessions.values()].at(-1).status, 'expired');
  });

  await t.test('a payment for an order that is gone raises an alert', async () => {
    const session = { id: 'cs_gone', client_reference_id: 'ord_gone', payment_status: 'paid', amount_total: 500, payment_intent: 'pi_gone', subscription: 'sub_gone' };
    await send('checkout.session.completed', session);
    const alerts = await alertsFor('payment.orphan.error', 'ord_gone');
    assert.equal(alerts.length, 1);
    assert.equal(alerts[0].paymentIntent, 'pi_gone');
    assert.equal(alerts[0].subscriptionId, 'sub_gone');
  });

  await t.test('a renewal for an order that is gone raises an alert, its first invoice does not', async () => {
    const invoice = { subscription: 'sub_lost', payment_intent: 'pi_lost', amount_paid: 900, subscription_details: { metadata: { order_id: 'ord_lost' } } };
    await send('invoice.paid', { ...invoice, id: 'in_lost1', billing_reason: 'subscription_create' });
    assert.equal((await alertsFor('payment.orphan.error', 'ord_lost')).length, 0);
    await send('invoice.paid', { ...invoice, id: 'in_lost2', billing_reason: 'subscription_cycle' });
    assert.equal((await alertsFor('payment.orphan.error', 'ord_lost')).length, 1);
  });

  await t.test('a payment for a report whose reading is gone raises an alert', async () => {
    const who = await customer();
    const order = await reportOrder(who);
    await database.run('UPDATE orders SET reading_id=NULL WHERE id=$1', [order.id]);
    await send('checkout.session.completed', paidSession(order, 'cs_noread', { payment_intent: 'pi_noread' }));
    assert.equal((await alertsFor('payment.unexpected.error', order.id)).length, 1);
    assert.notEqual((await orderRow(order.id)).status, 'paid');
  });

  await t.test('the overview counts what needs a look', async () => {
    const { alerts } = await expect(200, 'GET', '/api/admin/stats', { token: root });
    const { c } = await database.one("SELECT COUNT(*)::int AS c FROM audit_logs WHERE action LIKE 'payment.%.error'");
    assert.ok(c > 0);
    assert.equal(alerts.paymentProblems, c);
  });
});
