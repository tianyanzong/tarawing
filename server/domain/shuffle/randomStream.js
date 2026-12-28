'use strict';
const crypto = require('node:crypto');

const WORD_RANGE = 2 ** 32;

/**
 * Unsigned 32-bit words from HMAC-SHA256(seed, block counter): a
 * cryptographically strong sequence that one seed reproduces exactly.
 */
function createRandomStream(seed) {
  let block = Buffer.alloc(0);
  let offset = 0;
  let counter = 0n;
  return function nextUint32() {
    if (offset === block.length) {
      const input = Buffer.alloc(8);
      input.writeBigUInt64BE(counter);
      counter += 1n;
      block = crypto.createHmac('sha256', seed).update(input).digest();
      offset = 0;
    }
    const word = block.readUInt32BE(offset);
    offset += 4;
    return word;
  };
}

/** Uniform integer in [0, maxExclusive), by rejection sampling. */
function randomInt(nextUint32, maxExclusive) {
  if (!Number.isInteger(maxExclusive) || maxExclusive < 1 || maxExclusive > WORD_RANGE) {
    throw new RangeError(`maxExclusive must be an integer from 1 to 2^32, got ${maxExclusive}`);
  }
  // Words past the last full multiple would favour the low results.
  const limit = WORD_RANGE - (WORD_RANGE % maxExclusive);
  let word = nextUint32();
  while (word >= limit) word = nextUint32();
  return word % maxExclusive;
}

module.exports = { WORD_RANGE, createRandomStream, randomInt };
