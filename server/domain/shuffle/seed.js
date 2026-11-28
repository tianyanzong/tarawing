'use strict';
const crypto = require('node:crypto');

/**
 * Combines server randomness with the visitor's gesture digest. The server
 * bytes are the HMAC key and stay secret, so whatever entropy a client sends
 * it can neither predict nor steer the result; without any entropy the seed
 * is still fully random.
 */
function createSeed(entropy = '', randomBytes = crypto.randomBytes) {
  return crypto.createHmac('sha256', randomBytes(32)).update(entropy).digest();
}

module.exports = { createSeed };
