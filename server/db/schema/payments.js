'use strict';
// Orders, card payments and memberships.
const { now } = require('../pool');

async function createPayments(database) {
  await database.run(`CREATE TABLE IF NOT EXISTS orders (
    id             TEXT PRIMARY KEY,
    user_id        TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reading_id     TEXT REFERENCES readings(id) ON DELETE SET NULL,
    product_code   TEXT NOT NULL,
    amount_cents   INTEGER NOT NULL,
    currency       TEXT NOT NULL DEFAULT 'USD',
    channel        TEXT,            -- qr:<payment-method-id>|future gateway
    status         TEXT NOT NULL DEFAULT 'pending', -- pending|paid|failed|refunded|cancelled
    deleted        BOOLEAN NOT NULL DEFAULT false,
    paid_at        TEXT,
    created_at     TEXT NOT NULL,
    updated_at     TEXT NOT NULL
  )`);
  // What an admin needs to match a payment, and why one was turned down.
  for (const column of ['payment_reference', 'payment_method_name', 'submitted_at', 'review_note']) {
    await database.run(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS ${column} TEXT`);
  }
  // When an admin was told that the report of this order, or the answer to its follow-up, is due.
  await database.run('ALTER TABLE orders ADD COLUMN IF NOT EXISTS report_reminded_at TEXT');
  // When the customer was told that one of them is late.
  await database.run('ALTER TABLE orders ADD COLUMN IF NOT EXISTS late_told_at TEXT');
  // What the product cost before the customer's membership discount, for the books.
  await database.run('ALTER TABLE orders ADD COLUMN IF NOT EXISTS list_price_cents INTEGER');
  await database.run('ALTER TABLE orders ADD COLUMN IF NOT EXISTS discount_percent INTEGER');
  // Card payments through Stripe. An order is only ever paid by a verified webhook.
  for (const column of ['stripe_session_id', 'stripe_payment_intent', 'stripe_subscription_id', 'stripe_invoice_id']) {
    await database.run(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS ${column} TEXT`);
  }
  await database.run('ALTER TABLE orders ADD COLUMN IF NOT EXISTS livemode BOOLEAN');
  await database.run('CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_stripe_session ON orders(stripe_session_id) WHERE stripe_session_id IS NOT NULL');
  await database.run('CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_stripe_invoice ON orders(stripe_invoice_id) WHERE stripe_invoice_id IS NOT NULL');
  await database.run('CREATE INDEX IF NOT EXISTS idx_orders_stripe_subscription ON orders(stripe_subscription_id) WHERE stripe_subscription_id IS NOT NULL');
  await database.run('CREATE INDEX IF NOT EXISTS idx_orders_stripe_intent ON orders(stripe_payment_intent) WHERE stripe_payment_intent IS NOT NULL');
  await database.run(`CREATE TABLE IF NOT EXISTS stripe_events (
    id            TEXT PRIMARY KEY,
    type          TEXT NOT NULL,
    received_at   TEXT NOT NULL,
    processed_at  TEXT
  )`);
  await database.run('ALTER TABLE users ADD COLUMN IF NOT EXISTS stripe_customer_id TEXT');
  await database.run('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_stripe_customer ON users(stripe_customer_id) WHERE stripe_customer_id IS NOT NULL');
  // A customer's number at Stripe belongs to one mode: test and live know nothing of each other.
  await database.run(`CREATE TABLE IF NOT EXISTS stripe_customers (
    user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    livemode     BOOLEAN NOT NULL,
    customer_id  TEXT NOT NULL UNIQUE,
    created_at   TEXT NOT NULL,
    PRIMARY KEY (user_id, livemode)
  )`);
  // idx_orders_user_page covers it: an index on the first column of a longer one is only written, never needed.
  await database.run(`DROP INDEX IF EXISTS idx_orders_user`);
  await database.run(`CREATE INDEX IF NOT EXISTS idx_orders_user_page ON orders(user_id,created_at DESC,id DESC)`);
  await database.run(`CREATE INDEX IF NOT EXISTS idx_orders_page ON orders(deleted,created_at DESC,id DESC)`);
  await database.run(`CREATE INDEX IF NOT EXISTS idx_orders_status_page ON orders(deleted,status,created_at DESC,id DESC)`);

  // Preserve existing purchases while moving the old binary unlock state to
  // the explicit unpaid / payment-verification / paid state machine.
  await database.run(`
    UPDATE readings SET status='detail_paid'
    WHERE status='detail_unlocked'
      AND EXISTS (
        SELECT 1 FROM orders
        WHERE orders.reading_id=readings.id
          AND orders.product_code LIKE 'detail_%'
          AND orders.status='paid'
      )
  `);
  await database.run(`
    UPDATE readings SET status='detail_unpaid'
    WHERE status='detail_unlocked'
  `);

  // What a customer paid for (or was given) and when it runs out. One row is one
  // period; a renewal starts where the last one ends.
  await database.run(`CREATE TABLE IF NOT EXISTS memberships (
    id                  TEXT PRIMARY KEY,
    user_id             TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    level               TEXT NOT NULL,   -- advanced|vip
    source              TEXT NOT NULL,   -- purchase|trial|admin
    starts_at           TEXT NOT NULL,
    ends_at             TEXT NOT NULL,
    order_id            TEXT REFERENCES orders(id) ON DELETE SET NULL,
    reminded_at         TEXT,
    expired_notified_at TEXT,
    created_at          TEXT NOT NULL
  )`);
  await database.run('CREATE INDEX IF NOT EXISTS idx_memberships_user_end ON memberships(user_id,ends_at)');
  // One trial for each account, even when two requests arrive together.
  await database.run("CREATE UNIQUE INDEX IF NOT EXISTS idx_memberships_one_trial ON memberships(user_id) WHERE source='trial'");
  await database.run('CREATE UNIQUE INDEX IF NOT EXISTS idx_memberships_order ON memberships(order_id) WHERE order_id IS NOT NULL');

  // One unpaid order for a product. Of older duplicates the newest stays, which is the one the customer sees.
  await database.run(`UPDATE orders o SET status='failed', review_note='Replaced by a newer order.'
    WHERE o.status='pending' AND (o.reading_id IS NOT NULL OR (o.product_code LIKE 'membership_%' AND NOT o.deleted))
      AND EXISTS (SELECT 1 FROM orders n WHERE n.status='pending' AND n.product_code=o.product_code
        AND (n.reading_id=o.reading_id OR (n.reading_id IS NULL AND o.reading_id IS NULL AND n.user_id=o.user_id AND NOT n.deleted))
        AND (n.created_at,n.id) > (o.created_at,o.id))`);
  await database.run("CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_one_pending_report ON orders(reading_id,product_code) WHERE status='pending' AND reading_id IS NOT NULL");
  await database.run("CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_one_pending_membership ON orders(user_id,product_code) WHERE status='pending' AND reading_id IS NULL AND NOT deleted AND product_code LIKE 'membership_%'");
  await database.run('CREATE INDEX IF NOT EXISTS idx_orders_reading ON orders(reading_id) WHERE reading_id IS NOT NULL');

  // A customer's wish to have an order refunded. Kept apart from the order, whose record outlives the account.
  await database.run(`CREATE TABLE IF NOT EXISTS refund_requests (
    id           TEXT PRIMARY KEY,
    order_id     TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status       TEXT NOT NULL,   -- open|approved|declined|withdrawn
    reason       TEXT,
    hint_status  TEXT NOT NULL,   -- yes|no|check: the refund rule as it applied when it was asked
    hint_reason  TEXT NOT NULL,
    reply        TEXT,
    decided_by   TEXT,
    created_at   TEXT NOT NULL,
    decided_at   TEXT
  )`);
  // One for an order, unless it was withdrawn: a declined one is not asked again here.
  await database.run("CREATE UNIQUE INDEX IF NOT EXISTS idx_refund_requests_order ON refund_requests(order_id) WHERE status<>'withdrawn'");
  await database.run('CREATE INDEX IF NOT EXISTS idx_refund_requests_user ON refund_requests(user_id)');

  // Numbers kept on the account before they were kept by mode: the mode is that of its card orders.
  await database.run(`INSERT INTO stripe_customers (user_id,livemode,customer_id,created_at)
    SELECT u.id, COALESCE(
      (SELECT o.livemode FROM orders o WHERE o.user_id=u.id AND o.livemode IS NOT NULL ORDER BY o.created_at DESC LIMIT 1),
      (SELECT s.value->>'mode'='live' FROM settings s WHERE s.key='stripe'), false), u.stripe_customer_id, $1
    FROM users u WHERE u.stripe_customer_id IS NOT NULL ON CONFLICT DO NOTHING`, [now()]);
}

module.exports = { createPayments };
