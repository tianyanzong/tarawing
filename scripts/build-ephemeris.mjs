// Builds server/domain/astrology/data/ephemeris.bin and ephemeris.json: where the Sun, the
// Moon, the planets and Chiron stand from late 1799 to the first days of 2202, from NASA JPL Horizons
// (public data; DE441). Run it only to rebuild the table:
//   node scripts/build-ephemeris.mjs <cache folder>
// Asks Horizons for about 27 tables, one after another as it requires, and keeps them in the
// cache folder, so a second run downloads nothing.
//
// Each body's apparent longitude (true ecliptic and equinox of date, terrestrial time) is cut
// into pieces of a few days, and each piece is written as Chebyshev coefficients: 32-bit
// little-endian integers in thousandths of an arcsecond. ephemeris.json says how to read them.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const cache = process.argv[2];
if (!cache) throw new Error('Usage: node scripts/build-ephemeris.mjs <cache folder>');
mkdirSync(cache, { recursive: true });
const target = path.join(import.meta.dirname, '..', 'server', 'domain', 'astrology', 'data');

const START = 2378488;
const END = 2525340;
const MARGIN = 48;
const ROWS = 80000;
const MAS = 3600000;
const CIRCLE = 360 * MAS;
// Horizons code, days between samples, days in a piece, coefficients in a piece. The outer
// planets are the centres of their systems, as in Swiss Ephemeris: Horizons places the planet
// itself about a tenth of an arcsecond away, and Uranus, for which it has a newer orbit, up to
// 0.8 around 1800 and 2200.
const BODIES = {
  Sun: { code: 10, step: 1, days: 16, terms: 12 },
  Moon: { code: 301, step: 0.25, days: 4, terms: 12 },
  Mercury: { code: 199, step: 1, days: 8, terms: 11 },
  Venus: { code: 299, step: 1, days: 16, terms: 13 },
  Mars: { code: 499, step: 1, days: 16, terms: 13 },
  Jupiter: { code: 5, step: 1, days: 16, terms: 11 },
  Saturn: { code: 6, step: 1, days: 16, terms: 11 },
  Uranus: { code: 7, step: 1, days: 16, terms: 11 },
  Neptune: { code: 8, step: 1, days: 16, terms: 11 },
  Pluto: { code: 9, step: 1, days: 16, terms: 11 },
  // By its number as a minor planet. JPL improves its orbit (first seen in 1895) now and then;
  // solution 171 is within 2 arcseconds (three sigma) over the whole table.
  Chiron: { code: '2060;', step: 1, days: 16, terms: 11 },
};

async function table(code, step, from, to) {
  const file = path.join(cache, `${String(code).replace(';', '')}_${step}_${from}_${to}.txt`);
  if (!existsSync(file)) {
    const query = new URLSearchParams({
      format: 'text', COMMAND: `'${code}'`, OBJ_DATA: "'NO'", EPHEM_TYPE: "'OBSERVER'", CENTER: "'500@399'",
      START_TIME: `'JD${from}'`, STOP_TIME: `'JD${to}'`, STEP_SIZE: `'${Math.round((to - from) / step)}'`,
      TIME_TYPE: "'TT'", QUANTITIES: "'31'", CSV_FORMAT: "'YES'", CAL_FORMAT: "'JD'", EXTRA_PREC: "'YES'",
    });
    const started = Date.now();
    const response = await fetch(`https://ssd.jpl.nasa.gov/api/horizons.api?${query}`);
    const text = await response.text();
    if (!response.ok || !text.includes('$$SOE')) throw new Error(`Horizons refused ${code}: ${text.slice(-400)}`);
    writeFileSync(file, text);
    console.log(`${path.basename(file)} in ${((Date.now() - started) / 1000).toFixed(0)} s`);
  }
  return readFileSync(file, 'utf8').split('$$SOE')[1].split('$$EOE')[0].trim().split('\n')
    .map((line) => line.split(',')).map((cells) => [Number(cells[0]), Number(cells[3])]);
}

/** Longitudes at equal steps from START - MARGIN, unwrapped so that they never jump by a turn. */
async function samples({ code, step }) {
  const first = START - MARGIN;
  const count = (END + MARGIN - first) / step + 1;
  const values = new Float64Array(count);
  let turns = 0;
  let previous = null;
  for (let index = 0; index < count - 1; index += ROWS) {
    const last = Math.min(count - 1, index + ROWS);
    const rows = await table(code, step, first + index * step, first + last * step);
    if (rows.length !== last - index + 1) throw new Error(`${code}: ${rows.length} rows from ${index}`);
    rows.forEach(([day, longitude], row) => {
      if (Math.abs(day - (first + (index + row) * step)) > 1e-6) throw new Error(`${code}: unexpected day ${day}`);
      // The first row of a table repeats the last one of the table before.
      if (row === 0 && index > 0) return;
      if (previous !== null) turns += longitude - previous > 180 ? -1 : longitude - previous < -180 ? 1 : 0;
      previous = longitude;
      values[index + row] = longitude + turns * 360;
    });
  }
  return { first, step, values };
}

/** Between the samples: the polynomial through the twelve nearest ones. */
function interpolate({ first, step, values }, day) {
  const position = (day - first) / step;
  const from = Math.floor(position) - 5;
  let sum = 0;
  for (let i = 0; i < 12; i += 1) {
    let weight = 1;
    for (let j = 0; j < 12; j += 1) if (j !== i) weight *= (position - from - j) / (i - j);
    sum += weight * values[from + i];
  }
  return sum;
}

/** Chebyshev coefficients of the piece that starts at `from`, the first halved. */
function fit(source, from, days, terms) {
  const nodes = Array.from({ length: terms }, (_, j) => Math.cos((Math.PI * (j + 0.5)) / terms));
  const heights = nodes.map((x) => interpolate(source, from + (days / 2) * (1 + x)));
  return nodes.map((_, k) => heights.reduce(
    (sum, height, j) => sum + height * Math.cos((Math.PI * k * (j + 0.5)) / terms), 0,
  ) * ((k ? 2 : 1) / terms));
}

const layout = [];
const parts = [];
let offset = 0;
for (const [body, { code, step, days, terms }] of Object.entries(BODIES)) {
  const source = await samples({ code, step });
  const pieces = Math.ceil((END - START) / days);
  const integers = new Int32Array(pieces * terms);
  for (let piece = 0; piece < pieces; piece += 1) {
    const coefficients = fit(source, START + piece * days, days, terms).map((value) => Math.round(value * MAS));
    coefficients[0] = ((coefficients[0] % CIRCLE) + CIRCLE) % CIRCLE;
    integers.set(coefficients, piece * terms);
  }
  layout.push({ body, days, terms, offset });
  offset += integers.length;
  parts.push(integers);
}

const buffer = Buffer.alloc(offset * 4);
let at = 0;
for (const part of parts) for (const value of part) at = buffer.writeInt32LE(value, at);
writeFileSync(path.join(target, 'ephemeris.bin'), buffer);
writeFileSync(path.join(target, 'ephemeris.json'), `${JSON.stringify({
  source: 'NASA JPL Horizons, DE441, observer quantity 31 (apparent ecliptic longitude of date), geocentric',
  builtBy: 'scripts/build-ephemeris.mjs',
  startJulianDayTT: START,
  endJulianDayTT: END,
  unitsPerDegree: MAS,
  bodies: layout,
}, null, 2)}\n`);
console.log(`${(buffer.length / 1048576).toFixed(2)} MB`);
