'use strict';
// Encrypts the secrets kept in the settings (AI keys, the mail password, Stripe keys, two-step
// secrets), so that a copy of the database alone does not give them away.
const crypto = require('crypto');

const ENCRYPTION_VERSION = 'v1';

function encryptionKey() {
  const source = process.env.SETTINGS_ENCRYPTION_KEY || process.env.JWT_SECRET;
  if (!source) throw new Error('Settings encryption is not configured.');
  return crypto.createHash('sha256').update(source).digest();
}

function encryptSecret(value) {
  if (typeof value !== 'string' || !value) throw new Error('A non-empty secret is required.');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [
    'enc',
    ENCRYPTION_VERSION,
    iv.toString('base64'),
    tag.toString('base64'),
    encrypted.toString('base64'),
  ].join(':');
}

function decryptSecret(value) {
  try {
    if (typeof value !== 'string') throw new Error('invalid');
    const parts = value.split(':');
    if (parts.length !== 5 || parts[0] !== 'enc' || parts[1] !== ENCRYPTION_VERSION) {
      throw new Error('invalid');
    }
    const iv = Buffer.from(parts[2], 'base64');
    const tag = Buffer.from(parts[3], 'base64');
    const encrypted = Buffer.from(parts[4], 'base64');
    if (iv.length !== 12 || tag.length !== 16 || encrypted.length === 0) throw new Error('invalid');
    const decipher = crypto.createDecipheriv('aes-256-gcm', encryptionKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
  } catch {
    throw new Error('The stored secret could not be decrypted.');
  }
}

module.exports = {
  decryptSecret,
  encryptSecret,
};
