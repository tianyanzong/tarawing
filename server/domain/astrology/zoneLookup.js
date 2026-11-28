'use strict';
// The only place that talks to the time zone boundary library (CC0).
const lookup = require('@photostructure/tz-lookup');

/**
 * IANA zone for a location. The library's boundaries are compact and
 * approximate, so a place close to a zone border can resolve to its neighbour.
 */
const zoneAt = (latitude, longitude) => lookup(latitude, longitude);

module.exports = { zoneAt };
