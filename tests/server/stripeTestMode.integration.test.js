'use strict';
// Stripe's Test mode takes no money, so it is only for accounts an admin names,
// and what they pay with a test card is never counted as income.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
serverRequire('dotenv').config({ quiet: true });

const assert = require('node:assert/strict');
const test = require('node:test');
const { SUPER_ADMIN, startApiServer } = require('./support/apiServer');
const { fakeStripe } = require('./support/fakeStripe');

const connectionString = process.env.TEST_DATABASE_URL;
const dbTest = connectionString ? test : test.skip;
const PASSWORD = 'quiet-harbour-42';

dbTest('a test card pays only for named accounts, and is not income', { timeout: 300000 }, async (t) => {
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
  const register = async (email) => {
    const made = await expect(201, 'POST', '/api/auth/register', { body: { name: 'Card', email, password: PASSWORD } });
    return { token: made.token, id: made.user.id };
  };
  const tester = await register('tester@example.test');
  const customer = await register('customer@example.test');
  const save = (status, body) => expect(status, 'PUT', '/api/admin/stripe', { token: root, body: { enabled: true, ...body } });
  const offered = async (who) => (await expect(200, 'GET', '/api/pricing', who ? { token: who.token } : {})).cardPayments;
  const buy = (who) => expect(201, 'POST', '/api/membership/orders', { token: who.token, body: { level: 'advanced', period: 'monthly' } });

  await t.test('nobody is offered a test card until an account is named', async () => {
    const saved = await save(200, { mode: 'test', secretKey: 'sk_test_abcdefgh1234', webhookSecret: 'whsec_mode_secret' });
    assert.deepEqual(saved.testEmails, []);
    assert.deepEqual([await offered(null), await offered(tester)], [false, false]);
  });

  await t.test('only accounts that exist can be named, and saving without a list keeps it', async () => {
    const refused = await save(400, { mode: 'test', testEmails: ['tester@example.test', 'nobody@example.test'] });
    assert.match(refused.error, /nobody@example\.test/);
    await save(400, { mode: 'test', testEmails: ['not an address'] });
    assert.deepEqual((await save(200, { mode: 'test', testEmails: [' Tester@Example.test '] })).testEmails, ['tester@example.test']);
    assert.deepEqual((await save(200, { mode: 'test' })).testEmails, ['tester@example.test']);
  });

  const [testerOrder, customerOrder] = [await buy(tester), await buy(customer)];
  await t.test('only the named account can use a test card', async () => {
    assert.deepEqual([await offered(null), await offered(customer), await offered(tester)], [false, false, true]);
    await expect(400, 'POST', `/api/orders/${customerOrder.id}/checkout`, { token: customer.token });
    await expect(200, 'POST', `/api/orders/${testerOrder.id}/checkout`, { token: tester.token });
    for (const who of [customer, tester]) {
      await database.run(
        'INSERT INTO stripe_customers (user_id,livemode,customer_id,created_at) VALUES ($1,false,$2,$3)',
        [who.id, `cus_${who.id}`, new Date().toISOString()],
      );
    }
    await expect(400, 'POST', '/api/membership/portal', { token: customer.token });
    await expect(200, 'POST', '/api/membership/portal', { token: tester.token });
  });

  await t.test('the list follows the account, not the address', async () => {
    await database.run("UPDATE users SET email='renamed@example.test' WHERE id=$1", [tester.id]);
    assert.equal(await offered(tester), true);
    assert.deepEqual((await expect(200, 'GET', '/api/admin/stripe', { token: root })).testEmails, ['renamed@example.test']);
    // Whoever takes the old address is not let in.
    assert.equal(await offered(await register('tester@example.test')), false);
  });

  await t.test('a test payment is marked and left out of income; a QR payment is not', async () => {
    const paid = (id, more) => database.run(
      `UPDATE orders SET status='paid', paid_at=$2, ${more} WHERE id=$1`, [id, new Date().toISOString()],
    );
    /** Orders and cents in turn: all time, a day, today's point of the trend, membership sales. */
    const income = async () => {
      const stats = await expect(200, 'GET', '/api/admin/stats', { token: root });
      const { last30Days } = await expect(200, 'GET', '/api/admin/membership/overview', { token: root });
      return [stats, stats.periods.last24Hours, stats.trend.at(-1)].flatMap((part) => [part.paidOrders, part.revenueCents])
        .concat(last30Days.membership.orders, last30Days.membership.cents);
    };
    const before = await income();
    await paid(testerOrder.id, "channel='stripe', livemode=false");
    // A test page was opened, then the money came by QR code.
    await paid(customerOrder.id, "channel='qr:qr1', livemode=false");
    const { items } = await expect(200, 'GET', '/api/admin/orders?status=paid', { token: root });
    const mark = (order) => items.find((item) => item.id === order.id).testPayment;
    assert.deepEqual([mark(testerOrder), mark(customerOrder)], [true, false]);

    // Only the QR payment was added to what the demo orders came to.
    const cents = customerOrder.amountCents;
    assert.deepEqual(await income(), before.map((figure, i) => figure + (i % 2 ? cents : 1)));

    // A live card payment counts, and so does an order that cost nothing.
    await paid(testerOrder.id, "channel='stripe', livemode=true");
    assert.equal((await income())[0], before[0] + 2);
    await paid(testerOrder.id, "channel='member:free', livemode=NULL");
    assert.equal((await income())[0], before[0] + 2);
  });

  await t.test('live mode is open to every account', async () => {
    await save(200, { mode: 'live', secretKey: ['sk', 'live', '1234567890abcdef'].join('_') });
    assert.deepEqual([await offered(null), await offered(customer), await offered(tester)], [true, true, true]);
  });
});
