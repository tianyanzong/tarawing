'use strict';
// Time-based one-time codes (RFC 6238: SHA-1, six digits, 30 seconds), the form
// authenticator apps read. Pure: the caller supplies the secret and the time.
const crypto = require('node:crypto');

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const STEP_MS = 30000;
// A phone clock may be this many steps out either way.
const DRIFT_STEPS = 1;

function base32Encode(bytes) {
  let bits = '';
  for (const byte of bytes) bits += byte.toString(2).padStart(8, '0');
  return (bits.match(/.{1,5}/g) || []).map((group) => ALPHABET[parseInt(group.padEnd(5, '0'), 2)]).join('');
}

function base32Decode(text) {
  let bits = '';
  for (const char of text) bits += ALPHABET.indexOf(char).toString(2).padStart(5, '0');
  return Buffer.from((bits.match(/.{8}/g) || []).map((byte) => parseInt(byte, 2)));
}

const stepAt = (nowMs) => Math.floor(nowMs / STEP_MS);

function codeAt(secret, step) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const digest = crypto.createHmac('sha1', base32Decode(secret)).update(counter).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const value = digest.readUInt32BE(offset) & 0x7fffffff;
  return String(value % 1000000).padStart(6, '0');
}

/**
 * The time step `code` belongs to, or null. Steps up to and including
 * `afterStep` have been used, so a code cannot be entered twice.
 */
function matchStep(secret, code, nowMs, afterStep = -1) {
  if (!/^\d{6}$/.test(code || '')) return null;
  const current = stepAt(nowMs);
  for (let step = current - DRIFT_STEPS; step <= current + DRIFT_STEPS; step += 1) {
    if (step > afterStep && crypto.timingSafeEqual(Buffer.from(codeAt(secret, step)), Buffer.from(code))) return step;
  }
  return null;
}

function otpauthUrl(issuer, account, secret) {
  const name = encodeURIComponent(issuer);
  return `otpauth://totp/${name}:${encodeURIComponent(account)}?secret=${secret}&issuer=${name}`;
}

module.exports = { base32Decode, base32Encode, codeAt, matchStep, otpauthUrl, stepAt };
