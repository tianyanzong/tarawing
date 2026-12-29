'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
const test = require('node:test');
const assert = require('node:assert/strict');
const { crossAspects, findAspects } = serverRequire('./domain/astrology/aspects');
const { GROUPS, ORBS, SEPARATING_FACTOR, orbLimit } = serverRequire('./domain/astrology/orbs');

const pair = (first, second) => findAspects([
  { body: 'Sun', longitude: first }, { body: 'Moon', longitude: second },
], 'natal');

test('finds each major aspect up to its orb and not beyond', () => {
  const limits = [['conjunction', 0, 8], ['sextile', 60, 5], ['square', 90, 7], ['trine', 120, 8], ['opposition', 180, 8]];
  for (const [type, angle, orb] of limits) {
    const inside = angle === 180 ? angle - orb : angle + orb;
    const outside = angle === 180 ? angle - orb - 0.01 : angle + orb + 0.01;
    assert.deepEqual(pair(10, 10 + inside), [{ a: 'Sun', b: 'Moon', type, orb, phase: null }], `${type} at its limit`);
    assert.deepEqual(pair(10, 10 + outside), [], `${type} past its limit`);
  }
});

test('measures the short way round the circle', () => {
  assert.deepEqual(pair(358, 3), [{ a: 'Sun', b: 'Moon', type: 'conjunction', orb: 5, phase: null }]);
  assert.deepEqual(pair(350, 111), [{ a: 'Sun', b: 'Moon', type: 'trine', orb: 1, phase: null }]);
});

test('reports every pair once, tightest first', () => {
  const found = findAspects([
    { body: 'Sun', longitude: 0 }, { body: 'Moon', longitude: 93 }, { body: 'Mars', longitude: 181 },
  ], 'natal');
  assert.deepEqual(found.map((a) => `${a.a} ${a.type} ${a.b} ${a.orb}`), [
    'Sun opposition Mars 1', 'Moon square Mars 2', 'Sun square Moon 3',
  ]);
});

test('every body and angle has a group, and every kind of chart an orb for each', () => {
  assert.deepEqual(Object.values(GROUPS).flat().sort(), [
    'Ascendant', 'Chiron', 'Jupiter', 'Mars', 'Mercury', 'Midheaven', 'Moon', 'Neptune', 'Pluto', 'Saturn', 'Sun', 'Uranus', 'Venus',
  ]);
  const same = {
    transit: { conjunction: 3, sextile: 2, square: 3, trine: 3, opposition: 3 },
    synastry: { conjunction: 6, sextile: 4, square: 5, trine: 5, opposition: 6 },
    progression: { conjunction: 1, sextile: 1, square: 1, trine: 1, opposition: 1 },
  };
  for (const [kind, types] of Object.entries(same)) {
    for (const [type, degrees] of Object.entries(types)) {
      for (const body of Object.values(GROUPS).flat()) assert.equal(orbLimit(kind, type, body, 'Pluto', null), degrees, `${kind} ${type} ${body}`);
    }
  }
});

test('a birth chart holds the slow planets and the angles to tighter orbs than the Sun and Moon', () => {
  const groups = ['luminary', 'personal', 'social', 'outer', 'angle'];
  const expected = {
    conjunction: [8, 7, 6, 5, 6], opposition: [8, 7, 6, 5, 6], trine: [8, 6, 6, 5, 5], square: [7, 6, 6, 5, 5], sextile: [5, 4, 4, 3, 3],
  };
  for (const [type, degrees] of Object.entries(expected)) {
    groups.forEach((group, index) => {
      // Two of the same group, and one of them with Pluto, which never widens it.
      for (const body of GROUPS[group]) {
        assert.equal(orbLimit('natal', type, body, GROUPS[group][0], null), degrees[index], `${type} ${body}`);
        assert.equal(orbLimit('natal', type, 'Pluto', body, 'separating'), degrees[index], `${type} Pluto ${body}`);
      }
    });
  }
  const between = (first, second) => findAspects([{ body: first, longitude: 10 }, { body: second, longitude: 15.5 }], 'natal').length;
  assert.deepEqual([between('Uranus', 'Pluto'), between('Saturn', 'Pluto'), between('Sun', 'Pluto')], [0, 1, 1]);
});

test('of two bodies the wider orb counts, and a separating aspect can be held to a tighter one', () => {
  const table = { ...ORBS, natal: { ...ORBS.natal, conjunction: { ...ORBS.natal.conjunction, luminary: 9, outer: 4 } } };
  const factor = { ...SEPARATING_FACTOR, natal: 0.5 };
  assert.equal(orbLimit('natal', 'conjunction', 'Sun', 'Pluto', null, table, factor), 9);
  assert.equal(orbLimit('natal', 'conjunction', 'Pluto', 'Sun', 'applying', table, factor), 9);
  assert.equal(orbLimit('natal', 'conjunction', 'Pluto', 'Sun', 'separating', table, factor), 4.5);
  assert.equal(orbLimit('natal', 'conjunction', 'Pluto', 'Neptune', null, table, factor), 4);
});

const phaseOf = (a, b) => crossAspects([{ body: 'Mars', ...a }], [{ body: 'Sun', ...b }], 'natal')[0].phase;

test('an aspect is applying while its orb shrinks and separating while it grows', () => {
  const still = { longitude: 100, speed: 0 };
  // Conjunction, from both sides and in both directions.
  assert.equal(phaseOf({ longitude: 98, speed: 0.5 }, still), 'applying');
  assert.equal(phaseOf({ longitude: 102, speed: 0.5 }, still), 'separating');
  assert.equal(phaseOf({ longitude: 102, speed: -0.5 }, still), 'applying');
  assert.equal(phaseOf({ longitude: 98, speed: -0.5 }, still), 'separating');
  // A square on either side of the circle, and an opposition, which is the far end of it.
  assert.equal(phaseOf({ longitude: 188, speed: 0.5 }, still), 'applying');
  assert.equal(phaseOf({ longitude: 8, speed: 0.5 }, still), 'applying');
  assert.equal(phaseOf({ longitude: 12, speed: 0.5 }, still), 'separating');
  assert.equal(phaseOf({ longitude: 278, speed: 0.5 }, still), 'applying');
  assert.equal(phaseOf({ longitude: 282, speed: 0.5 }, still), 'separating');
  // Across 0 Aries, and with both moving: the faster one decides.
  assert.equal(phaseOf({ longitude: 359, speed: 1 }, { longitude: 1, speed: 0.2 }), 'applying');
  assert.equal(phaseOf({ longitude: 359, speed: 0.2 }, { longitude: 1, speed: 1 }), 'separating');
});

test('a phase is not given when a motion is unknown, equal, or could have passed the exact angle', () => {
  assert.equal(phaseOf({ longitude: 98 }, { longitude: 100, speed: 0 }), null);
  assert.equal(phaseOf({ longitude: 98, speed: 1 }, { longitude: 100, speed: 1 }), null);
  // The day it stands for runs over the exact angle, or over the turn from backwards to forwards.
  const day = (...states) => ({ ...states[1], states: states.map(({ longitude, speed }) => ({ longitude, speed })) });
  const still = { longitude: 100, speed: 0 };
  const at = (longitude, speed) => ({ longitude, speed });
  assert.equal(phaseOf(day(at(97, 1), at(98, 1), at(99, 1)), still), 'applying');
  assert.equal(phaseOf(day(at(98.5, 1), at(99.5, 1), at(100.5, 1)), still), null);
  assert.equal(phaseOf(day(at(98.01, -0.02), at(98, 0.01), at(98.02, 0.04)), still), null);
  // Either side may be the uncertain one.
  assert.equal(phaseOf(at(98, 1), day(at(97, 0), at(100, 0), at(103, 0))), null);
});
