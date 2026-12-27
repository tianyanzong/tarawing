'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const { serverRequire } = require('./support/serviceDatabase');

const { dueStatus, reportDueAt } = serverRequire('./domain/reportDue');

test('a report is due three days after its payment, and soon in the last day', () => {
  const paidAt = '2026-12-01T10:00:00.000Z';
  assert.equal(reportDueAt(paidAt), '2026-12-04T10:00:00.000Z');
  assert.equal(dueStatus(paidAt, '2026-12-03T09:59:59.000Z'), 'later');
  assert.equal(dueStatus(paidAt, '2026-12-03T10:00:00.000Z'), 'soon');
  assert.equal(dueStatus(paidAt, '2026-12-04T09:59:59.000Z'), 'soon');
  assert.equal(dueStatus(paidAt, '2026-12-04T10:00:00.000Z'), 'overdue');
});
