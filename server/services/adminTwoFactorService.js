'use strict';
// Two-step sign-in for admins: a one-time code from an authenticator app, with
// single-use recovery codes for a lost phone. A super admin decides whether it
// is required; it is off until then.
const crypto = require('crypto');
const { db, now } = require('../db');
const totp = require('../domain/totp');
const adminsRepo = require('../repositories/admins');
const settingsRepo = require('../repositories/settings');
const { signAdminToken } = require('../utils/signInTokens');
const { HttpError } = require('../utils/http');
const { comparePassword } = require('../utils/passwords');
const { recordAuditEvent } = require('./auditService');
const { decryptSecret, encryptSecret } = require('./secretBox');

const RECOVERY_CODES = 8;

const isRequired = async () => Boolean((await settingsRepo.getAdminSecurity(db)).requireTwoFactor);

const normalize = (code) => String(code || '').replace(/[^a-z0-9]/gi, '').toLowerCase();
const hashCode = (code) => crypto.createHash('sha256').update(normalize(code)).digest('hex');
const newRecoveryCode = () => {
  const text = totp.base32Encode(crypto.randomBytes(7)).slice(0, 10).toLowerCase();
  return `${text.slice(0, 5)}-${text.slice(5)}`;
};

/** A secret that no longer decrypts (the key changed) leaves only recovery codes. */
function readSecret(stored) {
  try { return decryptSecret(stored); } catch { return null; }
}

/** True once for a current code or an unused recovery code; either is then spent. */
async function verifyCode(admin, code) {
  const entered = normalize(code);
  const secret = readSecret(admin.totp_secret);
  if (/^\d{6}$/.test(entered)) {
    const step = secret && totp.matchStep(secret, entered, Date.now(), admin.totp_last_step ?? -1);
    return typeof step === 'number' && Boolean(await adminsRepo.useStep(db, admin.id, step));
  }
  const hashes = JSON.parse(admin.totp_recovery || '[]');
  const hash = hashCode(entered);
  if (!hashes.includes(hash)) return false;
  return Boolean(await adminsRepo.replaceRecovery(
    db, admin.id, admin.totp_recovery, hashes.filter((other) => other !== hash),
  ));
}

/** A new secret to add to an authenticator; it counts only once a code confirms it. */
async function beginEnrolment(admin) {
  const secret = totp.base32Encode(crypto.randomBytes(20));
  await adminsRepo.savePendingSecret(db, admin.id, encryptSecret(secret));
  return { secret, otpauthUrl: totp.otpauthUrl('Tarawing Admin', admin.username, secret) };
}

async function finishEnrolment(admin, code) {
  const secret = admin.totp_pending && readSecret(admin.totp_pending);
  const step = secret ? totp.matchStep(secret, normalize(code), Date.now()) : null;
  if (step === null) throw new HttpError(400, 'That code is not correct.');
  const recoveryCodes = Array.from({ length: RECOVERY_CODES }, newRecoveryCode);
  const updated = await adminsRepo.activateSecret(db, admin.id, {
    pending: admin.totp_pending, step, recovery: recoveryCodes.map(hashCode), at: now(),
  });
  if (!updated) throw new HttpError(409, 'The setup changed. Start it again.');
  await audit('admin.two_factor_enrolled', 'Set up two-step sign-in.', admin, admin.id);
  return { admin: updated, recoveryCodes };
}

const audit = (eventType, message, admin, target, metadata) => recordAuditEvent(db, {
  eventType, message, admin, target, metadata, level: 'warn',
});

async function status(actingAdmin) {
  const admin = await adminsRepo.findById(db, actingAdmin.id);
  return {
    required: await isRequired(),
    enrolled: Boolean(admin.totp_secret),
    recoveryCodesLeft: JSON.parse(admin.totp_recovery || '[]').length,
  };
}

async function setup(actingAdmin, { currentPassword, code }) {
  const admin = await adminsRepo.findById(db, actingAdmin.id);
  if (!(await comparePassword(currentPassword, admin.password))) {
    throw new HttpError(400, 'Current password is incorrect.');
  }
  if (admin.totp_secret && !(await verifyCode(admin, code))) {
    throw new HttpError(400, 'Enter a code from your current authenticator, or a recovery code.');
  }
  return beginEnrolment(admin);
}

async function confirm(actingAdmin, { code }) {
  const current = await adminsRepo.findById(db, actingAdmin.id);
  const { admin, recoveryCodes } = await finishEnrolment(current, code);
  return { token: signAdminToken(admin, { twoFactor: true }), recoveryCodes };
}

/** Turning it on or off takes a code, so the person doing it cannot be locked out. */
async function setRequired(actingAdmin, { required, code }) {
  const admin = await adminsRepo.findById(db, actingAdmin.id);
  if (!admin.totp_secret) throw new HttpError(400, 'Set up your own authenticator first.');
  if (!(await verifyCode(admin, code))) throw new HttpError(400, 'That code is not correct.');
  await settingsRepo.saveAdminSecurity(db, { requireTwoFactor: required }, now());
  await audit('admin.two_factor_policy', `Two-step sign-in ${required ? 'required' : 'turned off'}.`, actingAdmin, null, { required });
  return { required, token: signAdminToken(admin, { twoFactor: true }) };
}

/** For an admin who lost both the phone and the recovery codes. */
async function reset(adminId, actingAdmin) {
  if (adminId === actingAdmin.id) throw new HttpError(400, 'Another super admin must reset your account.');
  const admin = await adminsRepo.clearTwoFactor(db, adminId, now());
  if (!admin) throw new HttpError(404, 'Admin not found.');
  await audit('admin.two_factor_reset', `Reset two-step sign-in for ${admin.username}.`, actingAdmin, adminId);
}

module.exports = {
  beginEnrolment, confirm, finishEnrolment, isRequired, reset, setRequired, setup, status, verifyCode,
};
