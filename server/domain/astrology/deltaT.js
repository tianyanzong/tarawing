'use strict';
// Terrestrial time minus UTC. Positions are worked out in terrestrial time, which
// runs evenly; clocks follow the Earth, which does not.

const DAY = 86400000;
const EPOCH = Date.UTC(2000, 0, 1, 12);
const daysAt = (...date) => (Date.UTC(...date) - EPOCH) / DAY;

// 32.184 s, plus the 10 s that atomic time was ahead when leap seconds began.
const FIRST = 42.184;
const START = daysAt(1972, 0, 1);
// Every leap second so far (IERS): each adds one second from this day.
const LEAP_SECONDS = [
  [1972, 6], [1973, 0], [1974, 0], [1975, 0], [1976, 0], [1977, 0], [1978, 0], [1979, 0], [1980, 0],
  [1981, 6], [1982, 6], [1983, 6], [1985, 6], [1988, 0], [1990, 0], [1991, 0], [1992, 6], [1993, 6],
  [1994, 6], [1996, 0], [1997, 6], [1999, 0], [2006, 0], [2009, 0], [2012, 6], [2015, 6], [2017, 0],
].map(([year, month]) => daysAt(year, month, 1));
// No leap second is announced up to here. Later dates are a forecast.
const KNOWN_UNTIL = daysAt(2027, 0, 1);
const FADE_DAYS = 36525;

/** A leap second is spread over its day, so that the result never jumps. */
const counted = (days) => LEAP_SECONDS.reduce((sum, leap) => sum + Math.min(1, Math.max(0, days - leap)), FIRST);

/**
 * `days` since noon on 1 January 2000 (UTC). `model` is the long-term formula used
 * before 1972; after the known years the count passes over to it within a century.
 */
function deltaTSeconds(days, model) {
  if (days < START) return model(days);
  if (days <= KNOWN_UNTIL) return counted(days);
  const remaining = Math.max(0, 1 - (days - KNOWN_UNTIL) / FADE_DAYS);
  return model(days) + (counted(KNOWN_UNTIL) - model(KNOWN_UNTIL)) * remaining;
}

module.exports = { deltaTSeconds };
