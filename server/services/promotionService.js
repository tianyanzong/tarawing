'use strict';
// What an admin does on the promotions page: codes for everybody, codes for one person
// each, their results by channel, and the terms of the automatic coupons.
const { db, id, now } = require('../db');
const { defaultPromotionSettings, monthsLater, newCode, normaliseCode } = require('../domain/promo');
const { seesRevenue } = require('../domain/revenue');
const promosRepo = require('../repositories/promos');
const settingsRepo = require('../repositories/settings');
const { HttpError } = require('../utils/http');
const { recordAuditEvent } = require('./auditService');

const DEFAULT_MONTHS = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Stored values over the defaults. */
async function getPromotionSettings(database = db) {
  const base = defaultPromotionSettings();
  const stored = await settingsRepo.getPromotions(database);
  return { welcome: { ...base.welcome, ...stored?.welcome }, referral: { ...base.referral, ...stored?.referral } };
}

async function savePromotionSettings(input, admin) {
  await settingsRepo.savePromotions(db, input, now());
  await recordAuditEvent(db, {
    eventType: 'promotion.settings', message: 'Changed the new-customer coupon and the invitation reward.', admin, metadata: input,
  });
  return getPromotionSettings();
}

/** Where a code stands at this moment; its end needs no job to come. */
function stateOf(promo, at) {
  if (promo.status === 'ended' || promo.ends_at <= at) return 'ended';
  if (promo.status === 'paused') return 'paused';
  if (promo.starts_at > at) return 'scheduled';
  return 'running';
}

/** Three months unless an end is given; an end in the past or before the start is refused. */
function periodOf({ startsAt, endsAt }, at) {
  const from = startsAt ? new Date(startsAt).toISOString() : at;
  const until = endsAt ? new Date(endsAt).toISOString() : monthsLater(from, DEFAULT_MONTHS);
  if (until <= at) throw new HttpError(400, 'The end is in the past.');
  if (until <= from) throw new HttpError(400, 'The end must come after the start.');
  return { startsAt: from, endsAt: until };
}

async function listPromotions() {
  const at = now();
  return (await promosRepo.listPromotions(db, at)).map((row) => ({ ...row, state: stateOf(row, at) }));
}

async function findPromotion(promotionId) {
  const found = (await listPromotions()).find((row) => row.id === promotionId);
  if (!found) throw new HttpError(404, 'Promotion not found.');
  return found;
}

async function createPromotion(input, admin) {
  const at = now();
  const period = periodOf(input, at);
  const single = input.kind === 'single';
  const code = input.code ? normaliseCode(input.code) : null;
  if (code && await promosRepo.findByCode(db, code)) throw new HttpError(409, 'That code is already in use.');
  const batchId = id('prm');
  await db.tx(async (tx) => {
    for (let index = 0; index < (single ? input.count : 1); index += 1) {
      await promosRepo.insert(tx, {
        id: index ? id('prm') : batchId, batchId, code: code || newCode(), kind: input.kind, name: input.name,
        channel: input.channel || null, percentOff: input.percentOff ?? null, amountOffCents: input.amountOffCents ?? null,
        minCents: input.minCents, products: input.products?.length ? input.products : null,
        maxUses: single ? 1 : input.maxUses ?? null, oncePerUser: single ? false : input.oncePerUser,
        showAtCheckout: single ? false : input.showAtCheckout, ...period, createdBy: admin.id, at,
      });
    }
    await recordAuditEvent(tx, {
      eventType: 'promotion.create', message: `Created the promotion "${input.name}".`, admin, target: batchId,
      metadata: {
        kind: input.kind, code, codes: single ? input.count : 1, percentOff: input.percentOff, amountOffCents: input.amountOffCents,
        channel: input.channel || null, ...period,
      },
    });
  });
  return findPromotion(batchId);
}

/** What it takes off never changes, so a customer who saw a price gets it. An ended promotion stays ended. */
async function changePromotion(promotionId, input, admin) {
  const before = await findPromotion(promotionId);
  if (before.status === 'ended') throw new HttpError(409, 'This promotion was ended. Create a new one.');
  const endsAt = input.endsAt ? periodOf({ startsAt: before.starts_at, endsAt: input.endsAt }, now()).endsAt : undefined;
  const { name, channel, showAtCheckout, status } = input;
  await promosRepo.changePromotion(db, promotionId, {
    name, channel: channel === '' ? null : channel, showAtCheckout, status, endsAt, at: now(),
  });
  await recordAuditEvent(db, {
    eventType: 'promotion.change', message: `Changed the promotion "${before.name}".`, admin, target: promotionId,
    metadata: { ...input, ...(endsAt ? { endsAt, endedAt: before.ends_at } : {}) },
  });
  return findPromotion(promotionId);
}

async function listCodes(promotionId) {
  await findPromotion(promotionId);
  return promosRepo.listCodes(db, promotionId, now());
}

const MONEY = ['received_cents', 'discount_cents', 'refunded_cents'];
const COUNTS = ['paid_orders', 'free_orders', 'refunded_orders'];

/** Adds rows up under one key; a customer who used two codes counts for each. */
function addUp(rows, keyOf, label) {
  const sums = new Map();
  for (const row of rows) {
    const key = keyOf(row);
    const sum = sums.get(key) || { ...label(row), ...Object.fromEntries([...COUNTS, ...MONEY].map((field) => [field, 0])) };
    for (const field of [...COUNTS, ...MONEY]) sum[field] += row[field];
    sums.set(key, sum);
  }
  return [...sums.values()].sort((a, b) => b.received_cents - a.received_cents || b.paid_orders - a.paid_orders);
}

/** The amounts are left out for an admin who may not see revenue. */
const withoutMoney = (row) => Object.fromEntries(Object.entries(row).filter(([key]) => !MONEY.includes(key)));

/** Paid orders and money by channel and by promotion, over the last `days` (0 for all time). */
async function getResultsFor(admin, { days }) {
  const since = days ? new Date(Date.now() - days * DAY_MS).toISOString() : '';
  const rows = await promosRepo.results(db, since);
  const channels = addUp(
    rows.filter((row) => row.source === 'admin' && row.promotion_id), (row) => row.channel || '', (row) => ({ channel: row.channel }),
  );
  const promotions = addUp(rows, (row) => row.promotion_id || row.source, (row) => ({
    id: row.promotion_id, source: row.source, name: row.name, channel: row.promotion_id ? row.channel : null,
  }));
  const revenue = seesRevenue(admin);
  const shown = (list) => (revenue ? list : list.map(withoutMoney));
  return { revenue, channels: shown(channels), promotions: shown(promotions) };
}

module.exports = {
  changePromotion, createPromotion, getPromotionSettings, getResultsFor, listCodes, listPromotions, periodOf, savePromotionSettings, stateOf,
};
