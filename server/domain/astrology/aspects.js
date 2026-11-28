'use strict';
const { norm360 } = require('./zodiac');

const ASPECTS = [
  { type: 'conjunction', angle: 0, orb: 8 },
  { type: 'sextile', angle: 60, orb: 6 },
  { type: 'square', angle: 90, orb: 7 },
  { type: 'trine', angle: 120, orb: 8 },
  { type: 'opposition', angle: 180, orb: 8 },
];

/**
 * Major aspects between every pair of points, tightest first. Pairs for which
 * `skip` returns true are left out.
 */
function findAspects(points, skip = () => false) {
  const found = [];
  points.forEach((first, index) => {
    for (const second of points.slice(index + 1)) {
      if (skip(first, second)) continue;
      const separation = Math.abs(norm360(first.longitude - second.longitude + 180) - 180);
      const match = ASPECTS.find((aspect) => Math.abs(separation - aspect.angle) <= aspect.orb + 1e-9);
      if (match) {
        const orb = Math.round(Math.abs(separation - match.angle) * 100) / 100;
        found.push({ a: first.body, b: second.body, type: match.type, orb });
      }
    }
  });
  return found.sort((x, y) => x.orb - y.orb);
}

module.exports = { ASPECTS, findAspects };
