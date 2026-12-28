'use strict';
// Offsets from before 1972 that the time zone data built into Node has wrong, because it
// gives these zones the history of a neighbour. Made by scripts/build-historical-zones.mjs.
const { sameAs, zones } = require('./data/historicalZones.json');

/** Offset from UTC in seconds at the instant `ms`, or null where Node's own data is right. */
function historicalOffset(timeZone, ms) {
  const zone = zones[timeZone] || zones[sameAs[timeZone]];
  const second = ms / 1000;
  if (!zone || second >= zone.until) return null;
  const change = zone.changes.findLast(([from]) => from <= second);
  return change ? change[1] : zone.first;
}

module.exports = { historicalOffset };
