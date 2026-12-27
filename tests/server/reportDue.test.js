'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const { serverRequire } = require('./support/serviceDatabase');

const { dueStatus, needsTelling, reportDueAt } = serverRequire('./domain/reportDue');

test('a report is due three days after its payment, and soon in the last day', () => {
  const paidAt = '2026-12-01T10:00:00.000Z';
  assert.equal(reportDueAt(paidAt), '2026-12-04T10:00:00.000Z');
  assert.equal(dueStatus(paidAt, '2026-12-03T09:59:59.000Z'), 'later');
  assert.equal(dueStatus(paidAt, '2026-12-03T10:00:00.000Z'), 'soon');
  assert.equal(dueStatus(paidAt, '2026-12-04T09:59:59.000Z'), 'soon');
  assert.equal(dueStatus(paidAt, '2026-12-04T10:00:00.000Z'), 'overdue');
});

test('a report is told of when it is due soon, and once more when it is overdue', () => {
  const paidAt = '2026-12-01T10:00:00.000Z';
  const [later, soon, soonAgain, overdue, muchLater] = ['02T10', '03T10', '04T09', '04T10', '20T10'].map((when) => `2026-12-${when}:00:00.000Z`);
  assert.equal(needsTelling({ paidAt, toldAt: null }, later), false);
  assert.equal(needsTelling({ paidAt, toldAt: null }, soon), true);
  assert.equal(needsTelling({ paidAt, toldAt: soon }, soonAgain), false);
  assert.equal(needsTelling({ paidAt, toldAt: soon }, overdue), true);
  assert.equal(needsTelling({ paidAt, toldAt: overdue }, muchLater), false);
  assert.equal(needsTelling({ paidAt, toldAt: null }, muchLater), true, 'nobody could be told before');
});
