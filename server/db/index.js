/**
 * server/db/index.js — PostgreSQL schema v1 for Tarawing.
 *
 * Single `readings` table (JSONB input/result) replaces the reference
 * project's eight per-tool subtables — Tarawing's nine tools all share the
 * same shape (input → basic result → detailed result → optional AI reading),
 * so one flexible table is a better fit than eight near-identical ones.
 */
'use strict';
const { Pool } = require('pg');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { logger } = require('../utils/logger');
const { separateImages } = require('../domain/paymentImage');
const paymentImagesRepo = require('../repositories/paymentImages');
const { FAQ_SEED, ARTICLE_SEED } = require('./seed-data');
const {
  TEMPLATE_SEED_VERSION,
  seededEmailTemplates,
  withMissingSystemEmails,
  seededPdfTemplates,
} = require('../data/defaultTemplates');
const {
  DEMO_USER, DEMO_READINGS, DEMO_ORDERS, DEMO_NOTIFICATIONS, DEMO_CONSULTATIONS,
} = require('./demo-seed-data');

const BRAND_NAME = 'Tarawing';
// Categories added after launch; also filled into existing settings.
const NEW_CATEGORY_PRICES = {
  transit: { detail: 599, deepInsights: 999 },
  synastry: { detail: 599, deepInsights: 999 },
  // Only Deep Insights is charged; a whole year is a longer report.
  forecast: { detail: 0, deepInsights: 2900 },
  personal: { detail: 0, deepInsights: 4900 },
  relationship: { detail: 0, deepInsights: 2900 },
};
const LEGACY_BRAND_NAME = ['Tara', 'Wing'].join('');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgresql://localhost/tarawing',
  max: 10, idleTimeoutMillis: 30000, connectionTimeoutMillis: 5000,
});
pool.on('error', (err) => logger.error('DB pool error', { err }));

const db = {
  query: (sql, p = []) => pool.query(sql, p),
  one: async (sql, p = []) => { const r = await pool.query(sql, p); return r.rows[0] || null; },
  all: async (sql, p = []) => { const r = await pool.query(sql, p); return r.rows; },
  run: async (sql, p = []) => pool.query(sql, p),
  tx: async (fn) => {
    const client = await pool.connect();
    const scoped = {
      query: (sql, p = []) => client.query(sql, p),
      one: async (sql, p = []) => { const r = await client.query(sql, p); return r.rows[0] || null; },
      all: async (sql, p = []) => { const r = await client.query(sql, p); return r.rows; },
      run: async (sql, p = []) => client.query(sql, p),
    };
    try {
      await client.query('BEGIN');
      const result = await fn(scoped);
      await client.query('COMMIT');
      return result;
    } catch (e) {
      await client.query('ROLLBACK').catch(() => {});
      throw e;
    } finally {
      client.release();
    }
  },
};

const id = (prefix) => `${prefix}_${crypto.randomBytes(10).toString('hex')}`;
const now = () => new Date().toISOString();
const closeDb = () => pool.end();

async function dropAll(database = db) {
  logger.warn('DB_REINIT=true — dropping all tables in 3s (Ctrl+C to cancel)');
  await new Promise((r) => setTimeout(r, 3000));
  await database.run(`DROP TABLE IF EXISTS
    jobs, stripe_customers, page_views, visit_daily, visit_daily_pages, rate_limit_buckets,
    audit_logs, faq, articles, notifications, consultations, orders, memberships, stripe_events, payment_images,
    readings, auth_tokens, admins, settings, schema_migrations, users CASCADE`);
  logger.warn('All tables dropped');
}

async function initSchema(database = db) {
  if (process.env.DB_REINIT === 'true') {
    if (process.env.NODE_ENV === 'production') {
      logger.error('DB_REINIT=true is not allowed in production'); process.exit(1);
    }
    await dropAll(database);
  }

  await database.run(`CREATE TABLE IF NOT EXISTS schema_migrations (
    key         TEXT PRIMARY KEY,
    applied_at  TEXT NOT NULL
  )`);

  await database.run(`CREATE TABLE IF NOT EXISTS users (
    id           TEXT PRIMARY KEY,
    name         TEXT NOT NULL,
    email        TEXT NOT NULL UNIQUE,
    password     TEXT NOT NULL,
    role         TEXT NOT NULL DEFAULT 'normal', -- normal|banned_temp|banned_perm
    last_active  TEXT,
    created_at   TEXT NOT NULL,
    updated_at   TEXT NOT NULL
  )`);
  await database.run('ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified_at TEXT');
  // Set while an account is being deleted, so nothing is bought meanwhile.
  await database.run('ALTER TABLE users ADD COLUMN IF NOT EXISTS deleting_at TEXT');
  // Raised by every password change; sign-in tokens carrying an older number are refused.
  await database.run('ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 0');
  const verifiedBackfill = await database.one(
    'SELECT key FROM schema_migrations WHERE key=$1',
    ['users.email_verified_at_backfill_v1'],
  );
  if (!verifiedBackfill) {
    await database.run(
      'UPDATE users SET email_verified_at=COALESCE(updated_at,created_at) WHERE email_verified_at IS NULL',
    );
    await database.run(
      'INSERT INTO schema_migrations (key,applied_at) VALUES ($1,$2)',
      ['users.email_verified_at_backfill_v1', now()],
    );
  }

  await database.run(`CREATE TABLE IF NOT EXISTS auth_tokens (
    id          TEXT PRIMARY KEY,
    user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash  TEXT NOT NULL UNIQUE,
    purpose     TEXT NOT NULL,
    expires_at  TEXT NOT NULL,
    used_at     TEXT,
    created_at  TEXT NOT NULL
  )`);
  await database.run(`CREATE INDEX IF NOT EXISTS idx_auth_tokens_user_purpose
    ON auth_tokens(user_id,purpose,created_at DESC)`);

  await database.run(`CREATE TABLE IF NOT EXISTS admins (
    id           TEXT PRIMARY KEY,
    username     TEXT NOT NULL UNIQUE,
    password     TEXT NOT NULL,
    role         TEXT NOT NULL DEFAULT 'admin', -- super|admin
    permissions  TEXT NOT NULL DEFAULT '[]',    -- JSON array of domains
    status       TEXT NOT NULL DEFAULT 'enabled', -- enabled|disabled
    created_at   TEXT NOT NULL,
    updated_at   TEXT NOT NULL
  )`);

  // Raised by every admin password change, like users.token_version.
  await database.run('ALTER TABLE admins ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 0');
  // Two-step sign-in: the secrets are encrypted, recovery codes are hashes.
  await database.run('ALTER TABLE admins ADD COLUMN IF NOT EXISTS totp_secret TEXT');
  await database.run('ALTER TABLE admins ADD COLUMN IF NOT EXISTS totp_pending TEXT');
  await database.run('ALTER TABLE admins ADD COLUMN IF NOT EXISTS totp_last_step INTEGER');
  await database.run("ALTER TABLE admins ADD COLUMN IF NOT EXISTS totp_recovery TEXT NOT NULL DEFAULT '[]'");

  // type: astrology_natal | tarot | playing_cards | lenormand_pair |
  //       holy_triangle | gypsy_cross | hexagram | solomon_star | seven_planets
  // Report pipeline, free -> paid -> paid:
  //   simple_report       — free, generated on demand by a deterministic
  //                         server-side algorithm (server/services/reportService.js)
  //   detailed_report     — same algorithm but deeper; always viewable after
  //                         skip/QR submission, but Deep Insights remains
  //                         locked until an admin verifies payment.
  //   deep_insights_report — paid (tier 'deep_insights'), AI-written; either
  //                         auto-generated on payment (settings.aiMechanism)
  //                         or written/triggered manually by an admin
  await database.run(`CREATE TABLE IF NOT EXISTS readings (
    id                    TEXT PRIMARY KEY,
    user_id               TEXT REFERENCES users(id) ON DELETE CASCADE,
    type                  TEXT NOT NULL,
    question              TEXT,
    status                TEXT NOT NULL DEFAULT 'new', -- new|detail_unpaid|detail_tobepaid|detail_paid
    input_data            JSONB,
    result_basic          JSONB,
    simple_report         TEXT,
    detailed_report       TEXT,
    ai_prompt             TEXT,
    deep_insights_report  TEXT,
    admin_notes           TEXT,
    share_key             TEXT,
    created_at            TEXT NOT NULL,
    updated_at            TEXT NOT NULL
  )`);
  await database.run('ALTER TABLE readings ADD COLUMN IF NOT EXISTS ai_prompt TEXT');
  // Deep Insights written but not yet published to the customer.
  await database.run('ALTER TABLE readings ADD COLUMN IF NOT EXISTS deep_insights_draft TEXT');
  // Each report as a document of sections; the TEXT column is its plain form.
  // One follow-up question on a published Deep Insights report, answered the same way.
  for (const column of ['followup_question', 'followup_asked_at', 'followup_draft', 'followup_answer', 'followup_answered_at']) {
    await database.run(`ALTER TABLE readings ADD COLUMN IF NOT EXISTS ${column} TEXT`);
  }
  for (const column of ['simple_report_doc', 'detailed_report_doc', 'deep_insights_report_doc', 'deep_insights_draft_doc']) {
    await database.run(`ALTER TABLE readings ADD COLUMN IF NOT EXISTS ${column} JSONB`);
  }
  // What the owner says came of it; theirs alone.
  await database.run('ALTER TABLE readings ADD COLUMN IF NOT EXISTS outcome_note TEXT');
  await database.run('ALTER TABLE readings ADD COLUMN IF NOT EXISTS outcome_at TEXT');
  // The browser's number for one draw: asking again gives the stored reading, not new cards.
  await database.run('ALTER TABLE readings ADD COLUMN IF NOT EXISTS request_id TEXT');
  await database.run('CREATE UNIQUE INDEX IF NOT EXISTS idx_readings_request ON readings(request_id) WHERE request_id IS NOT NULL');
  // One daily card per person per day.
  await database.run(`CREATE UNIQUE INDEX IF NOT EXISTS idx_readings_daily
    ON readings (user_id, (input_data->>'dailyDate')) WHERE input_data->>'dailyDate' IS NOT NULL`);
  await database.run(`CREATE INDEX IF NOT EXISTS idx_readings_user ON readings(user_id)`);
  await database.run(`CREATE INDEX IF NOT EXISTS idx_readings_type ON readings(type)`);
  await database.run(`CREATE INDEX IF NOT EXISTS idx_readings_share_key ON readings(share_key)`);
  await database.run(`CREATE INDEX IF NOT EXISTS idx_readings_user_page ON readings(user_id,created_at DESC,id DESC)`);
  await database.run(`CREATE INDEX IF NOT EXISTS idx_readings_type_page ON readings(type,created_at DESC,id DESC)`);
  await database.run(`CREATE INDEX IF NOT EXISTS idx_readings_page ON readings(created_at DESC,id DESC)`);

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
  await database.run(`CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id)`);
  await database.run(`CREATE INDEX IF NOT EXISTS idx_orders_user_page ON orders(user_id,created_at DESC,id DESC)`);
  await database.run(`CREATE INDEX IF NOT EXISTS idx_orders_page ON orders(deleted,created_at DESC,id DESC)`);
  await database.run(`CREATE INDEX IF NOT EXISTS idx_orders_status_page ON orders(deleted,status,created_at DESC,id DESC)`);
  await database.run(`CREATE INDEX IF NOT EXISTS idx_users_page ON users(created_at DESC,id DESC)`);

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

  await database.run(`CREATE TABLE IF NOT EXISTS notifications (
    id          TEXT PRIMARY KEY,
    user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type        TEXT NOT NULL,
    message     TEXT NOT NULL,
    is_read     BOOLEAN NOT NULL DEFAULT false,
    created_at  TEXT NOT NULL
  )`);
  await database.run(`CREATE INDEX IF NOT EXISTS idx_notif_user ON notifications(user_id)`);

  await database.run(`CREATE TABLE IF NOT EXISTS consultations (
    id          TEXT PRIMARY KEY,
    user_id     TEXT REFERENCES users(id) ON DELETE SET NULL,
    name        TEXT,
    contact     TEXT,
    question    TEXT NOT NULL,
    status      TEXT NOT NULL DEFAULT 'open', -- awaiting_payment|open|answered|closed
    admin_reply TEXT,
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL
  )`);

  // The order that pays for the question; an admin sees it only once that order is paid.
  await database.run('ALTER TABLE consultations ADD COLUMN IF NOT EXISTS order_id TEXT REFERENCES orders(id) ON DELETE SET NULL');

  // One unpaid order for a product. Of older duplicates the newest stays, which is the one the customer sees.
  await database.run(`UPDATE orders o SET status='failed', review_note='Replaced by a newer order.'
    WHERE o.status='pending' AND (o.reading_id IS NOT NULL OR (o.product_code LIKE 'membership_%' AND NOT o.deleted))
      AND EXISTS (SELECT 1 FROM orders n WHERE n.status='pending' AND n.product_code=o.product_code
        AND (n.reading_id=o.reading_id OR (n.reading_id IS NULL AND o.reading_id IS NULL AND n.user_id=o.user_id AND NOT n.deleted))
        AND (n.created_at,n.id) > (o.created_at,o.id))`);
  await database.run("CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_one_pending_report ON orders(reading_id,product_code) WHERE status='pending' AND reading_id IS NOT NULL");
  await database.run("CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_one_pending_membership ON orders(user_id,product_code) WHERE status='pending' AND reading_id IS NULL AND NOT deleted AND product_code LIKE 'membership_%'");
  await database.run('CREATE INDEX IF NOT EXISTS idx_orders_reading ON orders(reading_id) WHERE reading_id IS NOT NULL');
  await database.run('CREATE INDEX IF NOT EXISTS idx_consultations_user_page ON consultations(user_id,created_at DESC)');
  await database.run('CREATE INDEX IF NOT EXISTS idx_consultations_order ON consultations(order_id) WHERE order_id IS NOT NULL');
  await database.run('CREATE INDEX IF NOT EXISTS idx_consultations_status_page ON consultations(status,created_at DESC)');

  await database.run(`CREATE TABLE IF NOT EXISTS articles (
    id          TEXT PRIMARY KEY,
    title       TEXT NOT NULL,
    slug        TEXT NOT NULL UNIQUE,
    category    TEXT NOT NULL,
    body        TEXT NOT NULL,
    published   BOOLEAN NOT NULL DEFAULT true,
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL
  )`);

  await database.run(`CREATE TABLE IF NOT EXISTS faq (
    id          TEXT PRIMARY KEY,
    question    TEXT NOT NULL,
    answer      TEXT NOT NULL,
    category    TEXT NOT NULL DEFAULT 'general',
    sort_order  INTEGER NOT NULL DEFAULT 0,
    published   BOOLEAN NOT NULL DEFAULT true,
    created_at  TEXT NOT NULL
  )`);

  await database.run(`CREATE TABLE IF NOT EXISTS settings (
    key         TEXT PRIMARY KEY,
    value       JSONB NOT NULL,
    updated_at  TEXT NOT NULL
  )`);

  // Raised by every save, so a save from an older copy is noticed.
  await database.run('ALTER TABLE settings ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1');
  // Numbers kept on the account before they were kept by mode: the mode is that of its card orders.
  await database.run(`INSERT INTO stripe_customers (user_id,livemode,customer_id,created_at)
    SELECT u.id, COALESCE(
      (SELECT o.livemode FROM orders o WHERE o.user_id=u.id AND o.livemode IS NOT NULL ORDER BY o.created_at DESC LIMIT 1),
      (SELECT s.value->>'mode'='live' FROM settings s WHERE s.key='stripe'), false), u.stripe_customer_id, $1
    FROM users u WHERE u.stripe_customer_id IS NOT NULL ON CONFLICT DO NOTHING`, [now()]);

  // Work done after a request: emails and AI drafts. See services/jobRunner.js.
  await database.run(`CREATE TABLE IF NOT EXISTS jobs (
    id            TEXT PRIMARY KEY,
    kind          TEXT NOT NULL,
    status        TEXT NOT NULL,   -- queued|running|done|failed
    payload       JSONB NOT NULL,
    dedupe_key    TEXT,
    user_id       TEXT REFERENCES users(id) ON DELETE CASCADE,
    reading_id    TEXT REFERENCES readings(id) ON DELETE CASCADE,
    attempts      INTEGER NOT NULL DEFAULT 0,
    max_attempts  INTEGER NOT NULL,
    run_at        TEXT NOT NULL,
    locked_until  TEXT,
    last_error    TEXT,
    created_at    TEXT NOT NULL,
    updated_at    TEXT NOT NULL
  )`);
  await database.run("CREATE INDEX IF NOT EXISTS idx_jobs_unfinished ON jobs(run_at) WHERE status IN ('queued','running')");
  await database.run("CREATE UNIQUE INDEX IF NOT EXISTS idx_jobs_dedupe ON jobs(dedupe_key) WHERE dedupe_key IS NOT NULL AND status IN ('queued','running')");
  await database.run('CREATE INDEX IF NOT EXISTS idx_jobs_user ON jobs(user_id) WHERE user_id IS NOT NULL');
  await database.run('CREATE INDEX IF NOT EXISTS idx_jobs_reading ON jobs(reading_id) WHERE reading_id IS NOT NULL');

  await database.run(`CREATE TABLE IF NOT EXISTS payment_images (
    id          TEXT PRIMARY KEY,   -- SHA-256 of the uploaded data URL
    mime        TEXT NOT NULL,
    data        BYTEA NOT NULL,
    created_at  TEXT NOT NULL
  )`);

  await database.run(`CREATE TABLE IF NOT EXISTS audit_logs (
    id          TEXT PRIMARY KEY,
    admin_id    TEXT,
    admin_name  TEXT,
    action      TEXT NOT NULL,
    target      TEXT,
    meta        JSONB,
    created_at  TEXT NOT NULL
  )`);
  await database.run('CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC)');
  await database.run('CREATE INDEX IF NOT EXISTS idx_audit_logs_action_created ON audit_logs(action,created_at DESC)');

  // Attempt counters for the rate limiter, shared by every process and restart.
  await database.run(`CREATE TABLE IF NOT EXISTS rate_limit_buckets (
    key       TEXT PRIMARY KEY,
    count     INTEGER NOT NULL,
    reset_at  BIGINT NOT NULL
  )`);
  await database.run('CREATE INDEX IF NOT EXISTS idx_rate_limit_reset ON rate_limit_buckets(reset_at)');

  // Visitor statistics: raw rows are pruned after 30 days, daily totals stay.
  await database.run(`CREATE TABLE IF NOT EXISTS page_views (
    id         TEXT PRIMARY KEY,
    at         TEXT NOT NULL,
    day        TEXT NOT NULL,
    path       TEXT NOT NULL,
    referrer   TEXT,
    visitor    TEXT NOT NULL,
    device     TEXT NOT NULL,
    signed_in  BOOLEAN NOT NULL DEFAULT false
  )`);
  await database.run('CREATE INDEX IF NOT EXISTS idx_page_views_day ON page_views(day,path)');
  await database.run('CREATE INDEX IF NOT EXISTS idx_page_views_at ON page_views(at DESC)');
  await database.run(`CREATE TABLE IF NOT EXISTS visit_daily (
    day              TEXT PRIMARY KEY,
    views            INTEGER NOT NULL,
    visitors         INTEGER NOT NULL,
    signed_in_views  INTEGER NOT NULL
  )`);
  await database.run(`CREATE TABLE IF NOT EXISTS visit_daily_pages (
    day       TEXT NOT NULL,
    path      TEXT NOT NULL,
    views     INTEGER NOT NULL,
    visitors  INTEGER NOT NULL,
    PRIMARY KEY (day, path)
  )`);

  logger.info('DB schema v1 ready');
}

async function ensureSuperAdmin(database = db) {
  const username = process.env.ADMIN_USERNAME || 'admin';
  const existing = await database.one('SELECT id FROM admins WHERE username=$1', [username]);
  if (existing) return;
  const password = process.env.ADMIN_TOKEN;
  if (!password) throw new Error('ADMIN_TOKEN is not set. It becomes the password of the first super admin; set it in server/.env.');
  const hash = await bcrypt.hash(password, 10);
  await database.run(
    `INSERT INTO admins (id, username, password, role, permissions, status, created_at, updated_at)
     VALUES ($1,$2,$3,'super',$4,'enabled',$5,$5)`,
    [id('adm'), username, hash, JSON.stringify(['users', 'orders', 'readings', 'consults', 'settings', 'content']), now()]
  );
  logger.info('Super admin created', { username });
}

async function seedDemoData(database = db) {
  await database.run('DELETE FROM readings WHERE id=$1', ['demo_rd_lenormand_crossroad']);

  let user = await database.one('SELECT id FROM users WHERE email=$1', [DEMO_USER.email]);
  if (!user) {
    const hash = await bcrypt.hash(DEMO_USER.password, 10);
    user = { id: id('usr') };
    await database.run(
      `INSERT INTO users (id,name,email,password,role,email_verified_at,created_at,updated_at)
       VALUES ($1,$2,$3,$4,'normal',$5,$5,$5)`,
      [user.id, DEMO_USER.name, DEMO_USER.email, hash, now()]
    );
  } else {
    await database.run(
      'UPDATE users SET email_verified_at=COALESCE(email_verified_at,updated_at) WHERE id=$1',
      [user.id],
    );
  }

  for (const reading of DEMO_READINGS) {
    await database.run(
      `INSERT INTO readings
       (id,user_id,type,question,status,input_data,result_basic,simple_report,detailed_report,deep_insights_report,
        created_at,updated_at,simple_report_doc,detailed_report_doc,deep_insights_report_doc)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$11,$12,$13,$14)
       ON CONFLICT (id) DO NOTHING`,
      [
        reading.id, user.id, reading.type, reading.question, reading.status,
        JSON.stringify(reading.inputData), JSON.stringify(reading.resultBasic),
        reading.simpleReport, reading.detailedReport, reading.deepInsightsReport, reading.createdAt,
        ...[reading.simpleReportDoc, reading.detailedReportDoc, reading.deepInsightsReportDoc]
          .map((doc) => (doc ? JSON.stringify(doc) : null)),
      ]
    );
  }

  for (const order of DEMO_ORDERS) {
    await database.run(
      `INSERT INTO orders
       (id,user_id,reading_id,product_code,amount_cents,currency,channel,status,paid_at,created_at,updated_at)
       VALUES ($1,$2,$3,$4,$5,'USD',$6,$7,$8,$9,$9)
       ON CONFLICT (id) DO NOTHING`,
      [
        order.id, user.id, order.readingId, order.productCode, order.amountCents,
        order.channel, order.status, order.paidAt, order.createdAt,
      ]
    );
  }

  for (const notice of DEMO_NOTIFICATIONS) {
    await database.run(
      `INSERT INTO notifications (id,user_id,type,message,is_read,created_at)
       VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (id) DO NOTHING`,
      [notice.id, user.id, notice.type, notice.message, notice.isRead, notice.createdAt]
    );
  }

  for (const consultation of DEMO_CONSULTATIONS) {
    await database.run(
      `INSERT INTO consultations
       (id,user_id,name,contact,question,status,admin_reply,created_at,updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$8)
       ON CONFLICT (id) DO NOTHING`,
      [
        consultation.id, user.id, consultation.name, consultation.contact,
        consultation.question, consultation.status, consultation.adminReply, consultation.createdAt,
      ]
    );
  }

  logger.info('Demo data ensured', { email: DEMO_USER.email, password: DEMO_USER.password });
}

async function seedFaq(database = db) {
  const count = await database.one('SELECT COUNT(*)::int AS c FROM faq');
  if (count && count.c > 0) return;
  for (const f of FAQ_SEED) {
    await database.run(
      `INSERT INTO faq (id,question,answer,category,sort_order,published,created_at) VALUES ($1,$2,$3,$4,$5,true,$6)`,
      [id('faq'), f.q, f.a, f.category, f.order, now()]
    );
  }
  logger.info('FAQ seeded', { count: FAQ_SEED.length });
}

async function seedArticles(database = db) {
  const count = await database.one('SELECT COUNT(*)::int AS c FROM articles');
  if (count && count.c > 0) return;
  for (const a of ARTICLE_SEED) {
    await database.run(
      `INSERT INTO articles (id,title,slug,category,body,published,created_at,updated_at) VALUES ($1,$2,$3,$4,$5,true,$6,$6)`,
      [id('art'), a.title, a.slug, a.category, a.body, now()]
    );
  }
  logger.info('Articles seeded', { count: ARTICLE_SEED.length });
}

async function seedSettings(database = db) {
  const existing = await database.one(`SELECT value FROM settings WHERE key='site'`);
  if (existing) {
    const normalized = JSON.stringify(existing.value).replaceAll(LEGACY_BRAND_NAME, BRAND_NAME);
    const value = JSON.parse(normalized);
    value.aiMechanism = {
      autoGenerateOnPayment: value.aiMechanism?.autoGenerateOnPayment !== false,
      endpoints: Array.isArray(value.aiMechanism?.endpoints) ? value.aiMechanism.endpoints : [],
    };
    // QR images used to be stored inside the settings.
    const { methods, images } = separateImages(Array.isArray(value.paymentMethods) ? value.paymentMethods : []);
    for (const image of images) await paymentImagesRepo.insertImage(database, { ...image, at: now() });
    value.paymentMethods = methods;
    if (value.supportEmail === 'support@tarawing.app') value.supportEmail = 'support@tarawing.com';
    if (value.pricing) value.pricing = { ...NEW_CATEGORY_PRICES, ...value.pricing };
    const seedTimestamp = now();
    if (value.templateSeedVersion !== TEMPLATE_SEED_VERSION) {
      value.emailTemplates = Array.isArray(value.emailTemplates) && value.emailTemplates.length > 0
        ? withMissingSystemEmails(value.emailTemplates, seedTimestamp)
        : seededEmailTemplates(seedTimestamp);
      if (!Array.isArray(value.pdfTemplates) || value.pdfTemplates.length === 0) {
        value.pdfTemplates = seededPdfTemplates(seedTimestamp);
      }
      value.templateSeedVersion = TEMPLATE_SEED_VERSION;
    }
    value.emailTemplates = Array.isArray(value.emailTemplates) ? value.emailTemplates : [];
    value.pdfTemplates = Array.isArray(value.pdfTemplates) ? value.pdfTemplates : [];
    value.freeformTemplates = Array.isArray(value.freeformTemplates) ? value.freeformTemplates : [];
    value.requireEmailVerification = value.requireEmailVerification === true;
    value.smtp = {
      enabled: false,
      host: '',
      port: 587,
      secure: false,
      username: '',
      fromName: 'Tarawing',
      fromEmail: '',
      replyTo: '',
      publicSiteUrl: 'http://localhost:3300',
      ...(value.smtp || {}),
    };
    const next = JSON.stringify(value);
    if (next !== JSON.stringify(existing.value)) {
      await database.run(
        `UPDATE settings SET value=$1, updated_at=$2 WHERE key='site'`,
        [next, now()],
      );
      logger.info('Normalized site settings');
    }
    return;
  }
  const seedTimestamp = now();
  await database.run(`INSERT INTO settings (key,value,updated_at) VALUES ('site',$1,$2)`, [
    JSON.stringify({
      siteName: BRAND_NAME,
      tagline: 'Read the Cosmos. Find Your Path.',
      donationEnabled: true,
      donationMessage: 'If this reading resonated with you, Tarawing runs on free will and free coffee. Any support keeps the lights (and the stars) on.',
      supportEmail: 'support@tarawing.com',
      requireEmailVerification: false,
      // Per-category pricing (cents) for the two paid report tiers.
      // Categories: tarot (single draws), astrology (natal chart + seven
      // planets), spreads (the Sacred Layout Engine). Admin-editable at
      // /admin/settings.
      pricing: {
        tarot: { detail: 299, deepInsights: 499 },
        astrology: { detail: 599, deepInsights: 999 },
        spreads: { detail: 399, deepInsights: 599 },
        ...NEW_CATEGORY_PRICES,
      },
      // Whether a paid Deep Insights order auto-generates its AI report the
      // moment payment completes, or waits for an admin to generate/write
      // it manually from the admin portal's Deep Insights queue.
      aiMechanism: {
        autoGenerateOnPayment: true,
        endpoints: [],
      },
      paymentMethods: [],
      emailTemplates: seededEmailTemplates(seedTimestamp),
      pdfTemplates: seededPdfTemplates(seedTimestamp),
      templateSeedVersion: TEMPLATE_SEED_VERSION,
      freeformTemplates: [],
      smtp: {
        enabled: false,
        host: '',
        port: 587,
        secure: false,
        username: '',
        passwordEncrypted: '',
        fromName: 'Tarawing',
        fromEmail: '',
        replyTo: '',
        publicSiteUrl: 'http://localhost:3300',
      },
    }),
    now(),
  ]);
  logger.info('Settings seeded');
}

async function normalizeBrandText(database = db) {
  for (const table of ['faq', 'articles', 'notifications']) {
    const columns = table === 'faq' ? ['question', 'answer']
      : table === 'articles' ? ['title', 'body']
        : ['message'];
    const assignments = columns.map((column) => `${column}=REPLACE(${column},$1,$2)`).join(',');
    const predicate = columns.map((column) => `POSITION($1 IN ${column}) > 0`).join(' OR ');
    await database.run(
      `UPDATE ${table} SET ${assignments} WHERE ${predicate}`,
      [LEGACY_BRAND_NAME, BRAND_NAME],
    );
  }
}

// Replaces the first-release pricing answer, only while it is still the untouched seed text.
async function updateLegacyFaq(database = db) {
  const old = 'Basic readings (Holy Triangle spread, single-card draws, Sun-sign summaries) are free. Detailed interpretations, deeper spreads, and full natal chart reports are unlocked through affordable one-time purchases.';
  const next = FAQ_SEED.find((f) => f.q === 'Is Tarawing free?');
  if (!next) return;
  await database.run('UPDATE faq SET answer=$1 WHERE question=$2 AND answer=$3', [next.a, next.q, old]);
}

module.exports = {
  updateLegacyFaq, db, closeDb, dropAll, initSchema, ensureSuperAdmin, seedDemoData, seedFaq,
  seedArticles, seedSettings, normalizeBrandText, id, now,
};
