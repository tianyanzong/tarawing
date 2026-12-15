'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const totp = require('../../server/domain/totp');

// RFC 6238 appendix B, SHA-1, cut to six digits.
const SECRET = totp.base32Encode(Buffer.from('12345678901234567890'));

test('base32 matches RFC 4648 and reads back', () => {
  assert.equal(SECRET, 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
  assert.equal(totp.base32Decode(SECRET).toString(), '12345678901234567890');
});

test('codes match the RFC 6238 vectors', () => {
  for (const [seconds, code] of [[59, '287082'], [1111111109, '081804'], [2000000000, '279037']]) {
    assert.equal(totp.codeAt(SECRET, totp.stepAt(seconds * 1000)), code);
  }
});

test('a code is accepted one step either side and no further', () => {
  const nowMs = 2000000000 * 1000;
  const step = totp.stepAt(nowMs);
  for (const offset of [-1, 0, 1]) {
    assert.equal(totp.matchStep(SECRET, totp.codeAt(SECRET, step + offset), nowMs), step + offset);
  }
  assert.equal(totp.matchStep(SECRET, totp.codeAt(SECRET, step + 2), nowMs), null);
});

test('a code already used, or an earlier one, is refused', () => {
  const nowMs = 2000000000 * 1000;
  const step = totp.stepAt(nowMs);
  assert.equal(totp.matchStep(SECRET, totp.codeAt(SECRET, step), nowMs, step), null);
  assert.equal(totp.matchStep(SECRET, totp.codeAt(SECRET, step - 1), nowMs, step), null);
});

test('anything that is not six digits is refused', () => {
  for (const value of ['', '12345', '1234567', 'abcdef', undefined]) {
    assert.equal(totp.matchStep(SECRET, value, 0), null);
  }
});

test('the setup link names the site and the account', () => {
  assert.equal(
    totp.otpauthUrl('Tarawing', 'a b', 'ABC'),
    'otpauth://totp/Tarawing:a%20b?secret=ABC&issuer=Tarawing',
  );
});
