'use strict';
const { db, id, now } = require('../db');
const settingsRepo = require('../repositories/settings');
const auditLogsRepo = require('../repositories/auditLogs');
const { HttpError } = require('../utils/http');
const { logger } = require('../utils/logger');
const { recordAuditEvent } = require('./auditService');
const { MailNotConfiguredError, sendTestEmail } = require('./mailService');
const { authorize, changedParts, report } = require('./sensitiveSettings');
const {
  assertCanDeleteEnabledTemplates,
  auditSettings,
  mergeAiEndpoints,
  mergeSmtpSettings,
  movedAiEndpoints,
  normalizeEnabledTemplates,
  publicPaymentMethods,
  publicSettings,
  settingsForAdmin,
  smtpServerMoved,
} = require('./settingsSecurity');

const getSiteSettings = (database = db) => settingsRepo.getSiteValue(database);

const getPublicSettings = async () => publicSettings(await getSiteSettings());
const getPaymentMethods = async () => publicPaymentMethods(await getSiteSettings());
const getPricing = async () => (await getSiteSettings()).pricing || {};
const getAdminSettings = async () => settingsForAdmin(await getSiteSettings());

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

function nextPaymentMethods(incoming) {
  const methods = incoming.map((method, index) => ({ ...method, order: index }));
  if (methods.some((method) => method.enabled && !method.qrImage)) {
    throw new HttpError(400, 'Every enabled payment method needs a QR image.');
  }
  return methods;
}

/** Merges a validated partial update into the stored settings and audits it. */
async function updateSettings(incoming, admin, currentPassword) {
  const current = await getSiteSettings();
  const next = { ...current, ...incoming };

  // A save that omits a price category keeps its current price.
  if (incoming.pricing) next.pricing = { ...current.pricing, ...incoming.pricing };
  if (incoming.aiMechanism) {
    next.aiMechanism = nextAiMechanism(current.aiMechanism, incoming.aiMechanism);
  }
  if (incoming.paymentMethods) {
    next.paymentMethods = nextPaymentMethods(incoming.paymentMethods);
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

  await settingsRepo.saveSiteValue(db, next, now());
  await auditLogsRepo.insertAdminAction(db, {
    id: id('log'), admin, action: 'settings.update', target: 'site', meta: auditSettings(next), at: now(),
  });
  if (sensitive.length) await report({ current, next, parts: sensitive, admin });
  return settingsForAdmin(next);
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
  getAdminSettings, getPaymentMethods, getPricing, getPublicSettings, getSiteSettings,
  sendSmtpTest, updateSettings,
};
