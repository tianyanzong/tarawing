'use strict';
// A stand-in for api.stripe.com that remembers what it was asked, and keeps the
// checkout pages and subscriptions a test needs to look at or change.
const http = require('node:http');

function fakeStripe() {
  const calls = [];
  const sessions = new Map();
  const subscriptions = new Map();
  const coupons = new Map();
  const byKey = new Map();
  /** Paths (`METHOD /path`) that fail until the test takes them out. */
  const failing = new Set();
  const missingCustomers = new Set();
  /** What happens (`METHOD /path` to a function) between a request arriving and its answer. */
  const meanwhile = new Map();

  function answer(method, path, params, key) {
    if (failing.has(`${method} ${path}`)) return [500, { error: { type: 'api_error', message: 'Stripe is unwell.' } }];
    const missing = [404, { error: { type: 'invalid_request_error', code: 'resource_missing', message: 'No such object.' } }];
    if (method === 'POST' && path === '/v1/checkout/sessions') {
      if (byKey.has(key)) return [200, byKey.get(key)];
      const id = `cs_test_${sessions.size + 1}`;
      const session = {
        id, url: `https://checkout.stripe.test/${id}`, livemode: false, status: 'open', payment_status: 'unpaid',
        amount_total: Number(params['line_items[0][price_data][unit_amount]'])
          - (coupons.get(params['discounts[0][coupon]']) || 0),
      };
      sessions.set(id, session);
      byKey.set(key, session);
      return [200, session];
    }
    if (method === 'POST' && path === '/v1/coupons') {
      if (byKey.has(key)) return [200, byKey.get(key)];
      const coupon = { id: `co_${coupons.size + 1}`, amount_off: Number(params.amount_off) };
      coupons.set(coupon.id, coupon.amount_off);
      byKey.set(key, coupon);
      return [200, coupon];
    }
    const page = /^\/v1\/checkout\/sessions\/([^/]+)(\/expire)?$/.exec(path);
    if (page) {
      const session = sessions.get(page[1]);
      if (!session) return missing;
      if (page[2]) {
        if (session.status !== 'open') return [400, { error: { message: 'Only open sessions can be expired.' } }];
        session.status = 'expired';
      }
      return [200, session];
    }
    if (path === '/v1/subscriptions') {
      return [200, { data: [...subscriptions.values()].filter((sub) => sub.customer === params.customer && sub.status !== 'canceled') }];
    }
    const subscription = /^\/v1\/subscriptions\/([^/]+)$/.exec(path);
    if (subscription && method === 'DELETE') {
      const found = subscriptions.get(subscription[1]);
      if (!found || found.status === 'canceled') return missing;
      found.status = 'canceled';
      return [200, found];
    }
    if (path === '/v1/billing_portal/sessions') return [200, { url: 'https://billing.stripe.test/p/1' }];
    if (method === 'DELETE' && missingCustomers.has(path.split('/').pop())) return missing;
    if (path === '/v1/refunds') return [200, { id: 're_1' }];
    return [200, { object: 'balance', deleted: true }];
  }

  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => { body += chunk; });
    req.on('end', async () => {
      const [path, query = ''] = req.url.split('?');
      const params = Object.fromEntries(new URLSearchParams(body || query));
      const key = req.headers['idempotency-key'];
      calls.push({ method: req.method, path, params, auth: req.headers.authorization, key });
      await meanwhile.get(`${req.method} ${path}`)?.(params);
      const [status, reply] = answer(req.method, path, params, key);
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(reply));
    });
  });
  const subscribe = (id, customer, extra = {}) => subscriptions.set(id, {
    id, customer, status: 'active', cancel_at_period_end: false, cancel_at: null, ...extra,
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({
    calls, failing, meanwhile, missingCustomers, sessions, subscribe, subscriptions,
    url: `http://127.0.0.1:${server.address().port}`, stop: () => new Promise((done) => server.close(done)),
  })));
}

module.exports = { fakeStripe };
