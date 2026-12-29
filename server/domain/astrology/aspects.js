'use strict';
const { orbLimit } = require('./orbs');
const { norm360 } = require('./zodiac');

const ASPECTS = [
  { type: 'conjunction', angle: 0 },
  { type: 'sextile', angle: 60 },
  { type: 'square', angle: 90 },
  { type: 'trine', angle: 120 },
  { type: 'opposition', angle: 180 },
];

/** 1 while the orb grows, -1 while it shrinks, 0 when neither or when a motion is unknown. */
function trend(first, second, angle) {
  const ahead = norm360(first.longitude - second.longitude + 180) - 180;
  const past = Math.abs(ahead) - angle;
  const widening = Math.sign(ahead || 1) * (first.speed - second.speed);
  // At the exact angle itself the orb can only grow.
  return widening ? Math.sign(past * widening || 1) : 0;
}

/**
 * Whether the aspect is closing ("applying") or opening ("separating") at this moment.
 * `moments` holds the two points at every moment the chart may stand for; null when
 * these do not agree, or when a motion is unknown.
 */
function phaseOf(moments, angle) {
  const trends = new Set(moments.map(([first, second]) => trend(first, second, angle)));
  if (trends.size > 1 || trends.has(0)) return null;
  return trends.has(-1) ? 'applying' : 'separating';
}

/** The major aspect between two points within the orbs of this `kind` of chart, or null. */
function aspectBetween(first, second, kind, moments) {
  const separation = Math.abs(norm360(first.longitude - second.longitude + 180) - 180);
  for (const { type, angle } of ASPECTS) {
    const distance = Math.abs(separation - angle);
    // Only a separating aspect can have a tighter orb than this one.
    if (distance <= orbLimit(kind, type, first.body, second.body, null) + 1e-9) {
      const phase = phaseOf(moments(), angle);
      return distance <= orbLimit(kind, type, first.body, second.body, phase) + 1e-9
        ? { a: first.body, b: second.body, type, orb: Math.round(distance * 100) / 100, phase } : null;
    }
  }
  return null;
}

const tightestFirst = (aspects) => aspects.sort((x, y) => x.orb - y.orb);

// A point of an uncertain moment carries `states`: its longitude and speed at the start, the
// middle and the end of what the moment may be.
const statesOf = (point) => point.states || [point];

/**
 * Major aspects between every pair of points of one chart, tightest first. Pairs for which
 * `skip` returns true are left out.
 */
function findAspects(points, kind, skip = () => false) {
  const found = [];
  points.forEach((first, index) => {
    for (const second of points.slice(index + 1)) {
      // One clock for both, so the states go in step.
      const moments = () => statesOf(first).map((state, at) => [state, statesOf(second)[at] || second]);
      const aspect = !skip(first, second) && aspectBetween(first, second, kind, moments);
      if (aspect) found.push(aspect);
    }
  });
  return tightestFirst(found);
}

/** Aspects from each point of `first` to each point of `second`, tightest first. */
function crossAspects(first, second, kind) {
  const found = first.flatMap((a) => second.map((b) => (
    aspectBetween(a, b, kind, () => statesOf(a).flatMap((one) => statesOf(b).map((other) => [one, other])))
  )));
  return tightestFirst(found.filter(Boolean));
}

module.exports = { ASPECTS, crossAspects, findAspects };
