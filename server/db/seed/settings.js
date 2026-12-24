'use strict';
// The site settings: the first row, and what older rows still lack.
const {
  TEMPLATE_SEED_VERSION,
  seededEmailTemplates,
  withMissingSystemEmails,
  seededPdfTemplates,
} = require('../../data/defaultTemplates');
const { separateImages } = require('../../domain/paymentImage');
const paymentImagesRepo = require('../../repositories/paymentImages');
const { logger } = require('../../utils/logger');
const { db, now } = require('../pool');
const { BRAND_NAME, LEGACY_BRAND_NAME } = require('./brand');

// Categories added after launch; also filled into existing settings.
const NEW_CATEGORY_PRICES = {
  transit: { detail: 599, deepInsights: 999 },
  synastry: { detail: 599, deepInsights: 999 },
  // Only Deep Insights is charged; a whole year is a longer report.
  forecast: { detail: 0, deepInsights: 2900 },
  personal: { detail: 0, deepInsights: 4900 },
  relationship: { detail: 0, deepInsights: 2900 },
};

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

module.exports = { seedSettings };
