'use strict';
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
const assert = require('node:assert/strict');
const test = require('node:test');

const { refundHint } = serverRequire('./domain/refundWindow');
const AT = '2026-12-23T00:00:00.000Z';
const DAY = 24 * 3600 * 1000;
const ago = (days) => new Date(Date.parse(AT) - days * DAY).toISOString();

test('inside 7 days and unused is a yes', () => {
  assert.equal(refundHint({ paidAt: ago(3), at: AT, kind: 'report', used: false }).status, 'yes');
  assert.equal(refundHint({ paidAt: ago(7), at: AT, kind: 'membership', used: false }).status, 'yes', 'day 7 itself still counts');
});

test('after 7 days it is a no, used or not', () => {
  const hint = refundHint({ paidAt: ago(7.01), at: AT, kind: 'report', used: false });
  assert.equal(hint.status, 'no');
  assert.match(hint.reason, /7 days/);
});

test('once used it is a no, with the reason for that product', () => {
  assert.match(refundHint({ paidAt: ago(1), at: AT, kind: 'report', used: true }).reason, /report/);
  assert.match(refundHint({ paidAt: ago(1), at: AT, kind: 'consultation', used: true }).reason, /consultation/);
  assert.equal(refundHint({ paidAt: ago(1), at: AT, kind: 'membership', used: true }).status, 'no');
});

test('what we still owe can be refunded after 7 days too', () => {
  const hint = refundHint({ paidAt: ago(8), at: AT, kind: 'report', used: false, owed: true });
  assert.equal(hint.status, 'yes');
  assert.match(hint.reason, /not delivered/i);
  assert.equal(refundHint({ paidAt: ago(30), at: AT, kind: 'consultation', used: false, owed: true }).status, 'yes');
  assert.match(refundHint({ paidAt: ago(2), at: AT, kind: 'report', used: false, owed: true }).reason, /Within 7 days/);
});

test('a published report whose follow-up answer is late is left to a person', () => {
  for (const days of [4, 20]) {
    const hint = refundHint({ paidAt: ago(days), at: AT, kind: 'report', used: true, answerLate: true });
    assert.equal(hint.status, 'check');
    assert.match(hint.reason, /follow-up/);
  }
});

test('what cannot be known is left to a person', () => {
  assert.equal(refundHint({ paidAt: ago(1), at: AT, kind: 'report', used: null }).status, 'check');
  assert.equal(refundHint({ paidAt: ago(1), at: AT, kind: null, used: false }).status, 'check');
  assert.equal(refundHint({ paidAt: null, at: AT, kind: 'report', used: false }).status, 'check');
});
