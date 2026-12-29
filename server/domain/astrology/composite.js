'use strict';
// The midpoint composite: one chart made from the halfway points of two.
const { findAspects } = require('./aspects');
const { aspectPoints } = require('./chart');
const { norm360, zodiacPoint } = require('./zodiac');

/** Halfway between two longitudes, the shorter way round. */
const midpoint = (a, b) => norm360(a + (norm360(b - a + 180) - 180) / 2);

/**
 * Midpoints of every body both charts have, and of the angles when both have
 * them. Composite houses are not calculated.
 */
function compositeChart(first, second) {
  const planets = first.planets.flatMap((planet) => {
    const other = second.planets.find((entry) => entry.body === planet.body);
    return other ? [{ body: planet.body, ...zodiacPoint(midpoint(planet.longitude, other.longitude)) }] : [];
  });

  let ascendant = null;
  let midheaven = null;
  if (first.ascendant && second.ascendant) {
    const mc = midpoint(first.midheaven.longitude, second.midheaven.longitude);
    const rising = midpoint(first.ascendant.longitude, second.ascendant.longitude);
    // Keep the Ascendant in the half of the zodiac that follows the Midheaven.
    ascendant = zodiacPoint(norm360(rising - mc) > 180 ? rising + 180 : rising);
    midheaven = zodiacPoint(mc);
  }

  return {
    planets,
    ascendant,
    midheaven,
    aspects: findAspects(
      aspectPoints({ planets, ascendant, midheaven }), 'natal', (a, b) => a.isAngle && b.isAngle,
    ),
  };
}

module.exports = { compositeChart, midpoint };
