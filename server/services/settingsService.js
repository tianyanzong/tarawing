'use strict';
const { db, id, now } = require('../db');
const { imageId, separateImages } = require('../domain/paymentImage');
const paymentImagesRepo = require('../repositories/paymentImages');
const settingsRepo = require('../repositories/settings');
const auditLogsRepo = require('../repositories/auditLogs');
const { HttpError } = require('../utils/http');
const { logger } = require('../utils/logger');
const { recordAuditEvent } = require('./auditService');
const { MailNotConfiguredError, sendTestEmail } = require('./mailService');
const { authorize, changedParts, report } = require('./sensitiveSettings');
const { mergeAiEndpoints, mergeSmtpSettings, movedAiEndpoints, smtpServerMoved } = require('./settingsMerge');
const { auditSettings, publicPaymentMethods, publicSettings, settingsForAdmin } = require('./settingsViews');
const { forgetSiteSettings, recentSiteSettings } = require('./siteSettingsCache');
const { assertCanDeleteEnabledTemplates, normalizeEnabledTemplates } = require('./templateRules');

const getSiteSettings = (database = db) => settingsRepo.getSiteValue(database);

const getPublicSettings = async () => publicSettings(await recentSiteSettings());
const getPaymentMethods = async () => publicPaymentMethods(await getSiteSettings());
async function getAdminSettings() {
  const { value, version } = await settingsRepo.getSite(db);
  return { ...settingsForAdmin(value), version };
}

function assertUniqueIds(templates, label) {
  const ids = templates.map((template) => template.id);
  if (new Set(ids).size !== ids.length) {
    throw new HttpError(400, `${label} template IDs must be unique.`);
  }
}

const withUpdatedAt = (templates) => templates.map((template) => ({
  ...template,
  updatedAt: template.updatedAt || now(),
}));

/** Email and PDF templates are bound to events, so one per event stays enabled. */
function nextEventTemplates(current, incoming, label, deletionLabel) {
  assertUniqueIds(incoming, label);
  try {
    assertCanDeleteEnabledTemplates(current, incoming, deletionLabel);
  } catch (error) {
    throw new HttpError(400, error.message);
  }
  return withUpdatedAt(normalizeEnabledTemplates(incoming));
}

function nextAiMechanism(current, incoming) {
  const [moved] = movedAiEndpoints(incoming.endpoints, current?.endpoints);
  if (moved) throw new HttpError(400, `Enter the API key again: the address of "${moved.name}" changed.`);
  const endpoints = mergeAiEndpoints(incoming.endpoints || [], current?.endpoints || []);
  if (endpoints.some((endpoint) => endpoint.enabled && !endpoint.apiKeyEncrypted)) {
    throw new HttpError(400, 'Every enabled AI provider needs an API key.');
  }
  return { autoGenerateOnPayment: incoming.autoGenerateOnPayment, endpoints };
}

/** The methods as they are stored, and the images that are new or sent again. */
async function nextPaymentMethods(incoming) {
  const { methods, images } = separateImages(incoming.map((method, index) => ({ ...method, order: index })));
  if (methods.some((method) => method.enabled && !method.qrImage)) {
    throw new HttpError(400, 'Every enabled payment method needs a QR image.');
  }
  const sent = new Set(images.map((image) => image.id));
  const kept = [...new Set(methods.map((method) => imageId(method.qrImage)))].filter((ref) => ref && !sent.has(ref));
  if (kept.length && (await paymentImagesRepo.countImages(db, kept)) !== kept.length) {
    throw new HttpError(400, 'A QR image is no longer stored. Choose the image again.');
  }
  return { methods, images };
}

/** A payment QR image by the id in its address. */
async function getPaymentImage(ref) {
  const image = /^[0-9a-f]{64}$/.test(ref) ? await paymentImagesRepo.findImage(db, ref) : null;
  if (!image) throw new HttpError(404, 'Image not found.');
  return image;
}

const changedMeanwhile = () => new HttpError(
  409, 'Somebody else saved the settings after you opened them. Reload the page, then make your change again.', { code: 'SETTINGS_CHANGED' },
);

/** Merges a validated partial update into the stored settings and audits it. */
async function updateSettings({ version: seen, ...incoming }, admin, currentPassword) {
  const { value: current, version } = await settingsRepo.getSite(db);
  if (seen !== undefined && seen !== version) throw changedMeanwhile();
  const next = { ...current, ...incoming };
  let newImages = [];

  // A save that omits a price category keeps its current price.
  if (incoming.pricing) next.pricing = { ...current.pricing, ...incoming.pricing };
  if (incoming.aiMechanism) {
    next.aiMechanism = nextAiMechanism(current.aiMechanism, incoming.aiMechanism);
  }
  if (incoming.paymentMethods) {
    ({ methods: next.paymentMethods, images: newImages } = await nextPaymentMethods(incoming.paymentMethods));
  }
  if (incoming.emailTemplates) {
    next.emailTemplates = nextEventTemplates(current.emailTemplates, incoming.emailTemplates, 'Email', 'email');
  }
  if (incoming.pdfTemplates) {
    next.pdfTemplates = nextEventTemplates(current.pdfTemplates, incoming.pdfTemplates, 'PDF', 'PDF');
  }
  if (incoming.freeformTemplates) {
    assertUniqueIds(incoming.freeformTemplates, 'Freeform');
    next.freeformTemplates = withUpdatedAt(incoming.freeformTemplates);
  }
  if (incoming.smtp) {
    if (smtpServerMoved(incoming.smtp, current.smtp)) {
      throw new HttpError(400, 'Enter the mail password again: the mail server changed.');
    }
    next.smtp = mergeSmtpSettings(incoming.smtp, current.smtp || {});
  }
  if (next.requireEmailVerification === true) {
    if (!next.smtp?.enabled || !next.smtp.host || !next.smtp.fromEmail || !next.smtp.publicSiteUrl) {
      throw new HttpError(400, 'Enable and complete SMTP settings before requiring email verification.');
    }
  }

  const sensitive = changedParts(current, next, incoming);
  if (sensitive.length) await authorize(admin, currentPassword);

  // Images are never removed: the audit log names them by the same hash.
  await db.tx(async (tx) => {
    for (const image of newImages) await paymentImagesRepo.insertImage(tx, { ...image, at: now() });
    const { rowCount } = await settingsRepo.saveSiteValue(tx, next, version, now());
    if (!rowCount) throw changedMeanwhile();
    await auditLogsRepo.insertAdminAction(tx, {
      id: id('log'), admin, action: 'settings.update', target: 'site', meta: auditSettings(next), at: now(),
    });
  });
  forgetSiteSettings();
  if (sensitive.length) await report({ current, next, parts: sensitive, admin });
  return { ...settingsForAdmin(next), version: version + 1 };
}

async function sendSmtpTest(to, admin) {
  const settings = await getSiteSettings();
  try {
    await sendTestEmail(settings.smtp || {}, to);
  } catch (err) {
    const notConfigured = err instanceof MailNotConfiguredError;
    if (!notConfigured) logger.error('SMTP test email failed', { err });
    await recordAuditEvent(db, {
      eventType: 'email.smtp_test.error',
      message: notConfigured ? 'SMTP test email failed: SMTP is not configured' : 'SMTP test email failed',
      level: 'error',
      admin,
      target: 'smtp',
      metadata: { errorName: err?.name, errorMessage: err?.message },
    }).catch((logError) => logger.error('Could not persist SMTP test error log', { err: logError }));
    if (notConfigured) throw new HttpError(400, err.message);
    throw new HttpError(502, 'Could not connect to the SMTP server. Check the saved SMTP settings.');
  }
}

module.exports = {
  getAdminSettings, getPaymentImage, getPaymentMethods, getPublicSettings, getSiteSettings,
  sendSmtpTest, updateSettings,
};
