'use strict';
// Stripe's switch, mode and keys. Their own settings row; the keys are stored
// encrypted and never sent back, only whether they are set and the last four characters.
const { db, now } = require('../db');
const { keyMatchesMode } = require('../domain/stripe');
const settingsRepo = require('../repositories/settings');
const { HttpError } = require('../utils/http');
const { recordAuditEvent } = require('./auditService');
const { decryptSecret, encryptSecret } = require('./settingsSecurity');

const WEBHOOK_PATH = '/api/stripe/webhook';

function readStored(stored) {
  return {
    enabled: stored.enabled === true,
    mode: stored.mode === 'live' ? 'live' : 'test',
    secretKeyEncrypted: stored.secretKeyEncrypted || null,
    secretKeyLast4: stored.secretKeyLast4 || '',
    webhookSecretEncrypted: stored.webhookSecretEncrypted || null,
  };
}

/** For the server only: the decrypted keys. Never put this in a response. */
async function getStripeConfig(database = db) {
  const stored = readStored(await settingsRepo.getStripe(database));
  return {
    enabled: stored.enabled,
    mode: stored.mode,
    secretKey: stored.secretKeyEncrypted ? decryptSecret(stored.secretKeyEncrypted) : null,
    webhookSecret: stored.webhookSecretEncrypted ? decryptSecret(stored.webhookSecretEncrypted) : null,
  };
}

/** New card payments may start only with the switch on and both keys in place. */
async function cardPaymentsAvailable(database = db) {
  const stored = readStored(await settingsRepo.getStripe(database));
  return stored.enabled && Boolean(stored.secretKeyEncrypted) && Boolean(stored.webhookSecretEncrypted);
}

async function getStripeAdminView(database = db) {
  const stored = readStored(await settingsRepo.getStripe(database));
  const hasSecretKey = Boolean(stored.secretKeyEncrypted);
  const hasWebhookSecret = Boolean(stored.webhookSecretEncrypted);
  return {
    enabled: stored.enabled,
    mode: stored.mode,
    hasSecretKey,
    secretKeyLast4: stored.secretKeyLast4,
    hasWebhookSecret,
    ready: stored.enabled && hasSecretKey && hasWebhookSecret,
    webhookPath: WEBHOOK_PATH,
  };
}

/** A blank key keeps the stored one. The key must fit the mode, so a live key cannot be saved in test mode. */
async function saveStripeSettings(input, admin) {
  const stored = readStored(await settingsRepo.getStripe(db));
  const next = { ...stored, enabled: input.enabled, mode: input.mode };
  const newKey = input.secretKey?.trim();
  if (newKey) {
    next.secretKeyEncrypted = encryptSecret(newKey);
    next.secretKeyLast4 = newKey.slice(-4);
  }
  const newWebhook = input.webhookSecret?.trim();
  if (newWebhook) next.webhookSecretEncrypted = encryptSecret(newWebhook);

  const key = newKey || (stored.secretKeyEncrypted ? decryptSecret(stored.secretKeyEncrypted) : null);
  if (key && !keyMatchesMode(key, next.mode)) {
    throw new HttpError(400, `The secret key does not belong to ${next.mode} mode.`);
  }
  if (next.enabled && (!next.secretKeyEncrypted || !next.webhookSecretEncrypted)) {
    throw new HttpError(400, 'Enter the secret key and the webhook secret before turning card payments on.');
  }
  await settingsRepo.saveStripe(db, next, now());
  await recordAuditEvent(db, {
    eventType: 'stripe.settings',
    message: 'Changed the Stripe settings.',
    admin,
    metadata: { enabled: next.enabled, mode: next.mode, keyChanged: Boolean(newKey), webhookSecretChanged: Boolean(newWebhook) },
  });
  return getStripeAdminView(db);
}

module.exports = { WEBHOOK_PATH, cardPaymentsAvailable, getStripeAdminView, getStripeConfig, saveStripeSettings };
