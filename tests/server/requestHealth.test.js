'use strict';
const { serverRequire } = require('./support/serviceDatabase');
const assert = require('node:assert/strict');
const test = require('node:test');
const { isSlowNotable, totalOf, troublesIn } = serverRequire('./domain/requestHealth');

test('a trouble needs both a number and a share of the requests', () => {
  const counts = (requests, errors, slow) => ({ requests, errors, slow });
  assert.deepEqual(troublesIn(counts(0, 0, 0)), []);
  assert.deepEqual(troublesIn(counts(4, 4, 4)), [], 'too few to tell');
  assert.deepEqual(troublesIn(counts(100, 5, 0)), ['errors']);
  assert.deepEqual(troublesIn(counts(101, 5, 0)), [], 'a small share');
  assert.deepEqual(troublesIn(counts(50, 0, 10)), ['slow']);
  assert.deepEqual(troublesIn(counts(51, 0, 10)), []);
  assert.deepEqual(troublesIn(counts(10, 10, 10)), ['errors', 'slow']);
});

test('a slow PDF now and then does not stand out', () => {
  assert.equal(isSlowNotable({ requests: 0, slow: 0 }), false);
  assert.equal(isSlowNotable({ requests: 1000, slow: 9 }), false);
  assert.equal(isSlowNotable({ requests: 1000, slow: 10 }), true);
});

test('counts are added up', () => {
  assert.deepEqual(totalOf([{ requests: 2, errors: 1, slow: 0 }, { requests: 3, errors: 0, slow: 2 }]), { requests: 5, errors: 1, slow: 2 });
});
