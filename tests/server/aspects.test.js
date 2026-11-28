'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
const test = require('node:test');
const assert = require('node:assert/strict');
const { findAspects } = serverRequire('./domain/astrology/aspects');

const pair = (first, second) => findAspects([
  { body: 'Sun', longitude: first }, { body: 'Moon', longitude: second },
]);

test('finds each major aspect up to its orb and not beyond', () => {
  const limits = [['conjunction', 0, 8], ['sextile', 60, 6], ['square', 90, 7], ['trine', 120, 8], ['opposition', 180, 8]];
  for (const [type, angle, orb] of limits) {
    const inside = angle === 180 ? angle - orb : angle + orb;
    const outside = angle === 180 ? angle - orb - 0.01 : angle + orb + 0.01;
    assert.deepEqual(pair(10, 10 + inside), [{ a: 'Sun', b: 'Moon', type, orb }], `${type} at its limit`);
    assert.deepEqual(pair(10, 10 + outside), [], `${type} past its limit`);
  }
});

test('measures the short way round the circle', () => {
  assert.deepEqual(pair(358, 3), [{ a: 'Sun', b: 'Moon', type: 'conjunction', orb: 5 }]);
  assert.deepEqual(pair(350, 111), [{ a: 'Sun', b: 'Moon', type: 'trine', orb: 1 }]);
});

test('reports every pair once, tightest first', () => {
  const found = findAspects([
    { body: 'Sun', longitude: 0 }, { body: 'Moon', longitude: 93 }, { body: 'Mars', longitude: 181 },
  ]);
  assert.deepEqual(found.map((a) => `${a.a} ${a.type} ${a.b} ${a.orb}`), [
    'Sun opposition Mars 1', 'Moon square Mars 2', 'Sun square Moon 3',
  ]);
});
