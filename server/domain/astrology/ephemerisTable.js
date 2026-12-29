'use strict';
// Where the Sun, the Moon, the planets and Chiron stand, from NASA JPL's DE441. The table holds
// Chebyshev coefficients (scripts/build-ephemeris.mjs explains the layout and builds it).
const fs = require('node:fs');
const path = require('node:path');
const layout = require('./data/ephemeris.json');

const J2000 = 2451545;
const bodies = new Map(layout.bodies.map((entry) => [entry.body, entry]));
// Read once, when the program (or a worker thread) loads its code: never while a request waits.
const bytes = fs.readFileSync(path.join(__dirname, 'data', 'ephemeris.bin'));
const coefficients = new Int32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));

/**
 * Apparent geocentric longitude on the true ecliptic and equinox of date, in degrees but not
 * yet brought into 0 to 360, and its speed in degrees a day. `daysTT` counts from J2000 in
 * terrestrial time. Null outside the table (late 1799 to the first days of 2202).
 */
function tablePosition(body, daysTT) {
  const day = daysTT + J2000 - layout.startJulianDayTT;
  if (!(day >= 0 && day < layout.endJulianDayTT - layout.startJulianDayTT)) return null;
  const { days, terms, offset } = bodies.get(body);
  const piece = Math.floor(day / days);
  const first = offset + piece * terms;
  // From -1 at the start of the piece to 1 at its end.
  const x = 2 * (day / days - piece) - 1;
  // Chebyshev polynomials and their slopes, each worked out from the two before it.
  let [before, now, slopeBefore, slopeNow] = [1, x, 0, 1];
  let longitude = coefficients[first];
  let slope = 0;
  for (let term = 1; term < terms; term += 1) {
    longitude += coefficients[first + term] * now;
    slope += coefficients[first + term] * slopeNow;
    [before, now, slopeBefore, slopeNow] = [
      now, 2 * x * now - before, slopeNow, 2 * now + 2 * x * slopeNow - slopeBefore,
    ];
  }
  return { longitude: longitude / layout.unitsPerDegree, speed: ((slope / layout.unitsPerDegree) * 2) / days };
}

module.exports = { tablePosition };
