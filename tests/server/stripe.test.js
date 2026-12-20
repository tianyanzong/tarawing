'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
const assert = require('node:assert/strict');
const test = require('node:test');

const {
  MIN_CHARGE_CENTS, encodeForm, keyMatchesMode, signPayload, verifySignature,
} = serverRequire('./domain/stripe');

const SECRET = 'whsec_unit_test_secret';
const PAYLOAD = JSON.stringify({ id: 'evt_1', type: 'invoice.paid' });
const NOW = 1_800_000_000;

test('a webhook signature checks the exact payload, the secret and the time', () => {
  const header = signPayload(PAYLOAD, SECRET, NOW);
  assert.equal(verifySignature({ payload: PAYLOAD, header, secret: SECRET, nowSeconds: NOW }), true);
  assert.equal(verifySignature({ payload: Buffer.from(PAYLOAD), header, secret: SECRET, nowSeconds: NOW + 299 }), true);
  // Tampered body, wrong secret, a replay later than five minutes, and no secret at all.
  assert.equal(verifySignature({ payload: `${PAYLOAD} `, header, secret: SECRET, nowSeconds: NOW }), false);
  assert.equal(verifySignature({ payload: PAYLOAD, header, secret: 'whsec_other', nowSeconds: NOW }), false);
  assert.equal(verifySignature({ payload: PAYLOAD, header, secret: SECRET, nowSeconds: NOW + 301 }), false);
  assert.equal(verifySignature({ payload: PAYLOAD, header, secret: '', nowSeconds: NOW }), false);
});

test('malformed signature headers are refused, and any one matching v1 is enough', () => {
  for (const header of [undefined, '', 'garbage', 't=abc,v1=00', `t=${NOW}`, `t=${NOW},v1=zz`, `v1=00`]) {
    assert.equal(verifySignature({ payload: PAYLOAD, header, secret: SECRET, nowSeconds: NOW }), false, String(header));
  }
  const good = signPayload(PAYLOAD, SECRET, NOW).split(',v1=')[1];
  // Stripe rotates secrets by sending two signatures.
  assert.equal(verifySignature({ payload: PAYLOAD, header: `t=${NOW},v1=${'0'.repeat(64)},v1=${good}`, secret: SECRET, nowSeconds: NOW }), true);
});

test('a key must belong to the mode it is saved under', () => {
  assert.equal(keyMatchesMode('sk_test_abcdefgh1234', 'test'), true);
  assert.equal(keyMatchesMode('rk_live_abcdefgh1234', 'live'), true);
  assert.equal(keyMatchesMode('sk_live_abcdefgh1234', 'test'), false);
  assert.equal(keyMatchesMode('pk_test_abcdefgh1234', 'test'), false);
  assert.equal(keyMatchesMode('sk_test_', 'test'), false);
  assert.equal(keyMatchesMode(undefined, 'test'), false);
});

test('requests to Stripe are encoded as nested forms', () => {
  assert.equal(
    decodeURIComponent(encodeForm({
      mode: 'payment', metadata: { order_id: 'o 1' }, line_items: [{ quantity: 1, price_data: { unit_amount: 500 } }], skip: undefined,
    })),
    'mode=payment&metadata[order_id]=o 1&line_items[0][quantity]=1&line_items[0][price_data][unit_amount]=500',
  );
  assert.equal(MIN_CHARGE_CENTS, 50);
});
