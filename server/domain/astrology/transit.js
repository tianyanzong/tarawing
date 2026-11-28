'use strict';
const { crossAspects } = require('./aspects');
const { aspectPoints, chartBodies, computeNatalChart, pickBirth, placeBodies } = require('./chart');
const { resolveBirthInstant } = require('./timezone');

// Tighter than natal orbs: a transit is about what is close now.
const TRANSIT_ORBS = { conjunction: 3, sextile: 2, square: 3, trine: 3, opposition: 3 };

/**
 * The sky on `transitDate` against a birth chart. The transit clock time is
 * read like the birth time (same zone or offset, with that date's daylight
 * saving) and defaults to noon.
 */
function computeTransitChart(input) {
  const birth = pickBirth(input);
  const natal = computeNatalChart(birth);
  const date = input.transitDate || new Date().toISOString().slice(0, 10);
  const moment = resolveBirthInstant({ ...birth, birthDate: date, birthTime: input.transitTime });
  const bodies = chartBodies(moment.utcDate);
  const cusps = natal.houses?.cusps.map((cusp) => cusp.longitude);
  const planets = placeBodies(bodies, cusps);

  const momentCaveats = moment.caveats
    .filter((caveat) => !natal.caveats.includes(caveat))
    .map((caveat) => `Transit time: ${caveat}`);

  return {
    kind: 'transit',
    natal,
    transit: { date, utcDate: moment.utcDate.toISOString(), time: moment.time, planets },
    // Only moving bodies transit; they can touch natal bodies and angles.
    aspects: crossAspects(aspectPoints({ planets }), aspectPoints(natal), TRANSIT_ORBS),
    caveats: [...natal.caveats, ...momentCaveats],
  };
}

module.exports = { TRANSIT_ORBS, computeTransitChart };
