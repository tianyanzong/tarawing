'use strict';
const { crossAspects } = require('./aspects');
const {
  birthPoints, chartBodies, clockDoubt, computeNatalChart, movingPoints, pickBirth, placeBodies,
} = require('./chart');
const { resolveBirthInstant } = require('./timezone');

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
    aspects: crossAspects(
      movingPoints(moment.utcDate, clockDoubt(!!input.transitTime, moment.time), bodies), birthPoints(natal), 'transit',
    ),
    caveats: [...natal.caveats, ...momentCaveats],
  };
}

module.exports = { computeTransitChart };
