'use strict';
const { norm360 } = require('./zodiac');

const ASPECTS = [
  { type: 'conjunction', angle: 0, orb: 8 },
  { type: 'sextile', angle: 60, orb: 6 },
  { type: 'square', angle: 90, orb: 7 },
  { type: 'trine', angle: 120, orb: 8 },
  { type: 'opposition', angle: 180, orb: 8 },
];
const NATAL_ORBS = Object.fromEntries(ASPECTS.map((aspect) => [aspect.type, aspect.orb]));

/** The major aspect between two points within the given orbs, or null. */
function aspectBetween(first, second, orbs) {
  const separation = Math.abs(norm360(first.longitude - second.longitude + 180) - 180);
  const match = ASPECTS.find((aspect) => Math.abs(separation - aspect.angle) <= orbs[aspect.type] + 1e-9);
  if (!match) return null;
  const orb = Math.round(Math.abs(separation - match.angle) * 100) / 100;
  return { a: first.body, b: second.body, type: match.type, orb };
}

const tightestFirst = (aspects) => aspects.sort((x, y) => x.orb - y.orb);

/**
 * Major aspects between every pair of points of one chart, tightest first.
 * Pairs for which `skip` returns true are left out.
 */
function findAspects(points, skip = () => false) {
  const found = [];
  points.forEach((first, index) => {
    for (const second of points.slice(index + 1)) {
      const aspect = !skip(first, second) && aspectBetween(first, second, NATAL_ORBS);
      if (aspect) found.push(aspect);
    }
  });
  return tightestFirst(found);
}

/** Aspects from each point of `first` to each point of `second`, tightest first. */
function crossAspects(first, second, orbs) {
  const found = first.flatMap((a) => second.map((b) => aspectBetween(a, b, orbs)));
  return tightestFirst(found.filter(Boolean));
}

module.exports = { ASPECTS, crossAspects, findAspects };
