'use strict';
// Membership prices, the trial and per-product discounts. Kept in their own
// settings row, apart from the site settings.
const { db, now } = require('../db');
const { defaultMembershipSettings, settingsToApi } = require('../domain/membership');
const settingsRepo = require('../repositories/settings');
const { recordAuditEvent } = require('./auditService');

/** Stored values over the defaults, so a missing product or plan is never undefined. */
function merge(stored) {
  const base = defaultMembershipSettings();
  if (!stored) return base;
  return {
    trialDays: stored.trialDays ?? base.trialDays,
    trialLevel: stored.trialLevel ?? base.trialLevel,
    detailFreeDays: stored.detailFreeDays ?? base.detailFreeDays,
    consultationCents: stored.consultationCents ?? base.consultationCents,
    plans: {
      advanced: { ...base.plans.advanced, ...stored.plans?.advanced },
      vip: { ...base.plans.vip, ...stored.plans?.vip },
    },
    discounts: {
      advanced: { ...base.discounts.advanced, ...stored.discounts?.advanced },
      vip: { ...base.discounts.vip, ...stored.discounts?.vip },
    },
  };
}

const getMembershipSettings = async (database = db) => merge(await settingsRepo.getMembership(database));

async function saveMembershipSettings(input, admin) {
  const next = merge(input);
  await settingsRepo.saveMembership(db, next, now());
  await recordAuditEvent(db, {
    eventType: 'membership.settings',
    message: 'Changed membership prices and discounts.',
    admin,
    metadata: { plans: next.plans, consultationCents: next.consultationCents, trialDays: next.trialDays },
  });
  return next;
}

/** What a visitor may see of the offer: plans, the trial and each level's discounts. */
async function getMembershipOffer(database = db) {
  const { plans, trialDays, trialLevel, detailFreeDays, discounts } = settingsToApi(await getMembershipSettings(database));
  return { plans, trialDays, trialLevel, detailFreeDays, discounts };
}

module.exports = { getMembershipOffer, getMembershipSettings, saveMembershipSettings };
