'use strict';
// Historical UTC offsets, daylight saving included, come from the time zone
// database built into Node (ICU), corrected before 1972 by historicalOffsets.js.
const { historicalOffset } = require('./historicalOffsets');
const { toUtcDate } = require('./time');
const { zoneAt, zonesNearby } = require('./zoneLookup');

const DAY = 86400000;
const ASSUMED_UTC = 'No time zone could be determined, so the birth time is read as UTC. Add a birthplace or choose a time zone.';
const SKIPPED = 'That clock time did not exist there (the clocks jumped forward), so the chart uses the time just after the jump.';
const REPEATED = 'That clock time happened twice there (the clocks went back), so the chart uses the first one. Enter a UTC offset if it was the second.';
const XINJIANG = 'Asia/Urumqi';
const BEIJING = 'Asia/Shanghai';
const XINJIANG_CLOCKS = 'This chart reads the birth time as Xinjiang time (Asia/Urumqi). Many records there use Beijing time, two hours ahead: if yours does, choose the time zone Asia/Shanghai.';
const borderCaveat = (used, others) => `This birthplace is close to a time zone border. The chart uses ${used}; if the clocks there followed ${others.join(' or ')}, choose that time zone.`;

const formatters = new Map();
function formatterFor(timeZone) {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'longOffset' });
    formatters.set(timeZone, formatter);
  }
  return formatter;
}

function isValidTimeZone(timeZone) {
  // Names only: Intl also accepts offsets such as "+08:00".
  if (typeof timeZone !== 'string' || !/^[A-Za-z]/.test(timeZone)) return false;
  try {
    formatterFor(timeZone);
    return true;
  } catch {
    return false;
  }
}

/** Offset from UTC in milliseconds that `timeZone` used at the instant `ms`. */
function offsetAt(timeZone, ms) {
  const historical = historicalOffset(timeZone, ms);
  if (historical !== null) return historical * 1000;
  const name = formatterFor(timeZone).formatToParts(ms).find((part) => part.type === 'timeZoneName').value;
  const match = /GMT([+-])(\d{2}):(\d{2})(?::(\d{2}))?/.exec(name);
  if (!match) return 0; // plain "GMT"
  const [, sign, hours, minutes, seconds = '0'] = match;
  return (sign === '-' ? -1 : 1) * ((Number(hours) * 60 + Number(minutes)) * 60 + Number(seconds)) * 1000;
}

/** The UTC instant of a wall-clock time (expressed as if it were UTC) in a zone. */
function fromWallClock(timeZone, wall) {
  // Offsets a day either side cover any single clock change in between.
  const before = offsetAt(timeZone, wall - DAY);
  const candidates = [...new Set([before, offsetAt(timeZone, wall + DAY)])]
    .map((offset) => wall - offset)
    .filter((utc) => offsetAt(timeZone, utc) === wall - utc)
    .sort((a, b) => a - b);
  if (candidates.length === 0) return { utc: wall - before, caveat: SKIPPED };
  return { utc: candidates[0], caveat: candidates.length > 1 ? REPEATED : null };
}

/** What to ask about a zone that may not be the one the birth was recorded in. */
function doubtsAbout(timeZone, wall, utc, { latitude, longitude, timeZone: chosen }) {
  const doubts = [];
  const differs = (other) => fromWallClock(other, wall).utc !== utc;
  if (timeZone === XINJIANG && differs(BEIJING)) doubts.push(XINJIANG_CLOCKS);
  if (!chosen) {
    const others = zonesNearby(latitude, longitude)
      // Zones at sea are not where anybody was born, and Beijing time was just asked about.
      .filter((other) => !other.startsWith('Etc/') && !(doubts.length && other === BEIJING))
      .filter(differs);
    if (others.length) doubts.push(borderCaveat(timeZone, others));
  }
  return doubts;
}

/**
 * When a birth happened. A manual offset wins, then a chosen zone, then the
 * zone of the birthplace; with none of these the clock time is read as UTC.
 */
function resolveBirthInstant(input) {
  const { latitude, longitude, timezoneOffsetMinutes } = input;
  if (Number.isFinite(timezoneOffsetMinutes)) {
    return {
      utcDate: toUtcDate(input),
      time: {
        timeZone: null,
        offsetMinutes: timezoneOffsetMinutes,
        utcOffsetSeconds: timezoneOffsetMinutes * 60,
        source: 'manual',
      },
      caveats: [],
    };
  }
  const located = Number.isFinite(latitude) && Number.isFinite(longitude);
  const timeZone = input.timeZone || (located ? zoneAt(latitude, longitude) : null);
  const wall = toUtcDate({ ...input, timezoneOffsetMinutes: 0 }).getTime();
  if (!timeZone) {
    return {
      utcDate: new Date(wall),
      time: { timeZone: null, offsetMinutes: 0, utcOffsetSeconds: 0, source: 'assumed_utc' },
      caveats: [ASSUMED_UTC],
    };
  }
  const { utc, caveat } = fromWallClock(timeZone, wall);
  return {
    utcDate: new Date(utc),
    time: {
      timeZone,
      offsetMinutes: Math.round((wall - utc) / 60000),
      // Old local times were not whole minutes from UTC.
      utcOffsetSeconds: (wall - utc) / 1000,
      source: input.timeZone ? 'chosen' : 'birthplace',
    },
    // Without a clock time, noon was assumed and which clock it was is irrelevant.
    caveats: input.birthTime ? [...(caveat ? [caveat] : []), ...doubtsAbout(timeZone, wall, utc, input)] : [],
  };
}

module.exports = { isValidTimeZone, resolveBirthInstant };
