'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);

const assert = require('node:assert/strict');
const test = require('node:test');
const {
  DETAIL_PAID,
  DETAIL_TOBEPAID,
  DETAIL_UNPAID,
  detailAccessFromStatus,
  orderReference,
  submittedOrderStatus,
  verificationStatusForTier,
} = serverRequire('./services/reportFlowService');
const { S } = serverRequire('./schemas');

test('maps report statuses to detail access and paid entitlement', () => {
  assert.deepEqual(detailAccessFromStatus('new'), { accessible: false, paid: false });
  assert.deepEqual(detailAccessFromStatus(DETAIL_UNPAID), { accessible: true, paid: false });
  assert.deepEqual(detailAccessFromStatus(DETAIL_TOBEPAID), { accessible: true, paid: false });
  assert.deepEqual(detailAccessFromStatus(DETAIL_PAID), { accessible: true, paid: true });
});

test('an order has a short reference a customer can write on a payment', () => {
  assert.equal(orderReference('ord_0123456789abcdef0a1b'), 'TW-CDEF0A1B');
});

test('a detailed report or Deep Insights can be ordered, with an optional payment reference', () => {
  assert.equal(S.createOrder.safeParse({ readingId: 'rd', tier: 'detail' }).success, true);
  assert.equal(S.createOrder.safeParse({ readingId: 'rd', tier: 'consultation' }).success, false);
  assert.equal(S.createOrder.safeParse({ readingId: 'rd', tier: 'deep_insights' }).success, true);
  assert.equal(S.submitPayment.safeParse({ paymentMethodId: 'pm', paymentReference: 'x'.repeat(81) }).success, false);
});

test('maps payment tiers to submitted and verified states', () => {
  assert.equal(verificationStatusForTier('detail'), DETAIL_TOBEPAID);
  assert.equal(verificationStatusForTier('deep_insights'), 'deep_insights_tobepaid');
  assert.equal(submittedOrderStatus(DETAIL_TOBEPAID), 'detail');
  assert.equal(submittedOrderStatus('deep_insights_tobepaid'), 'deep_insights');
  assert.equal(submittedOrderStatus('pending'), null);
});

test('requires a payment method when submitting a QR payment', () => {
  assert.equal(S.submitPayment.safeParse({ paymentMethodId: 'pm_paypal' }).success, true);
  assert.equal(S.submitPayment.safeParse({ paymentMethodId: '' }).success, false);
});
