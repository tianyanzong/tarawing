'use strict';
// How far from exact an aspect still counts, in degrees. Only data: change a number here
// and every chart cast from then on follows it.

const GROUPS = {
  luminary: ['Sun', 'Moon'],
  personal: ['Mercury', 'Venus', 'Mars'],
  social: ['Jupiter', 'Saturn'],
  outer: ['Uranus', 'Neptune', 'Pluto', 'Chiron'],
  angle: ['Ascendant', 'Midheaven'],
};
const GROUP_OF = Object.fromEntries(
  Object.entries(GROUPS).flatMap(([group, bodies]) => bodies.map((body) => [body, group])),
);

const everyGroup = (degrees) => Object.fromEntries(Object.keys(GROUPS).map((group) => [group, degrees]));

// Kind of chart -> aspect -> group. To treat one group apart: { ...everyGroup(8), outer: 5 }.
const ORBS = {
  natal: {
    conjunction: everyGroup(8), sextile: everyGroup(6), square: everyGroup(7), trine: everyGroup(8), opposition: everyGroup(8),
  },
  // Tighter than natal orbs: a transit is about what is close now.
  transit: {
    conjunction: everyGroup(3), sextile: everyGroup(2), square: everyGroup(3), trine: everyGroup(3), opposition: everyGroup(3),
  },
  synastry: {
    conjunction: everyGroup(6), sextile: everyGroup(4), square: everyGroup(5), trine: everyGroup(5), opposition: everyGroup(6),
  },
  // Progressed bodies move slowly, so only near-exact contacts count.
  progression: {
    conjunction: everyGroup(1), sextile: everyGroup(1), square: everyGroup(1), trine: everyGroup(1), opposition: everyGroup(1),
  },
};
// The orb of a separating aspect as a share of the applying one. Two births share no moment,
// so a synastry aspect has no phase.
const SEPARATING_FACTOR = { natal: 1, transit: 1, synastry: 1, progression: 1 };

/** The orb for two bodies: the wider of theirs, held tighter once the aspect separates. */
function orbLimit(kind, type, first, second, phase, orbs = ORBS, factors = SEPARATING_FACTOR) {
  const byGroup = orbs[kind][type];
  const widest = Math.max(byGroup[GROUP_OF[first]], byGroup[GROUP_OF[second]]);
  return phase === 'separating' ? widest * factors[kind] : widest;
}

module.exports = { GROUPS, ORBS, SEPARATING_FACTOR, orbLimit };
