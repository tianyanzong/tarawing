'use strict';
// The only place that talks to the time zone boundary library (CC0).
const lookup = require('@photostructure/tz-lookup');

/**
 * IANA zone for a location. The library's boundaries are compact and
 * approximate, so a place close to a zone border can resolve to its neighbour.
 */
const zoneAt = (latitude, longitude) => lookup(latitude, longitude);

const NEAR_KM = 25;
const KM_PER_DEGREE = 111.2;
const RAD = Math.PI / 180;

/** The other zones found within about 25 km, looking in eight directions. */
function zonesNearby(latitude, longitude) {
  const own = zoneAt(latitude, longitude);
  const reach = NEAR_KM / KM_PER_DEGREE;
  // Meridians meet at the poles; there a small step covers every longitude.
  const eastward = reach / Math.max(0.01, Math.cos(latitude * RAD));
  const found = new Set();
  for (let step = 0; step < 8; step += 1) {
    const angle = step * 45 * RAD;
    const north = Math.min(90, Math.max(-90, latitude + reach * Math.sin(angle)));
    const east = longitude + eastward * Math.cos(angle);
    found.add(zoneAt(north, ((((east + 180) % 360) + 360) % 360) - 180));
  }
  found.delete(own);
  return [...found];
}

module.exports = { zoneAt, zonesNearby };
