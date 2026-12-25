'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
const test = require('node:test');
const assert = require('node:assert/strict');
const { chartBodies, computeNatalChart } = serverRequire('./domain/astrology/chart');
const { compositeChart, midpoint } = serverRequire('./domain/astrology/composite');
const { planetLongitudes } = serverRequire('./domain/astrology/ephemeris');
const { planetaryReturn, secondaryProgressions } = serverRequire('./domain/astrology/forecast');
const { computeSynastryChart } = serverRequire('./domain/astrology/synastry');
const { computeTransitChart } = serverRequire('./domain/astrology/transit');
const { norm360 } = serverRequire('./domain/astrology/zodiac');
const { buildDetailedAiPrompt, generateDetailedReportBundle, generateSimpleReport } = serverRequire('./services/reportService');

const BIRTH = { birthDate: '1992-04-18', birthTime: '08:30', latitude: -33.8688, longitude: 151.2093 };
const PARTNER = { birthDate: '1990-11-02', birthTime: '17:45', latitude: 51.5072, longitude: -0.1276, name: 'Ben' };
const PLACE = { latitude: BIRTH.latitude, longitude: BIRTH.longitude };
const natal = computeNatalChart(BIRTH);
const born = Date.parse(natal.utcDate);
const DAY = 86400000;
const AS_OF = new Date('2026-11-28T00:00:00Z');
const separation = (a, b) => Math.abs(norm360(a - b + 180) - 180);
const longitudeAt = (body, ms) => planetLongitudes(new Date(ms), [body])[0].longitude;

test('secondary progressions read one day after birth for each year of life', () => {
  const asOf = new Date(born + 34 * 365.24219 * DAY);
  const progressed = secondaryProgressions(natal, asOf);
  assert.equal(progressed.age, 34);
  const expected = chartBodies(new Date(born + 34 * DAY));
  progressed.planets.forEach((planet, index) => {
    assert.equal(planet.body, expected[index].body);
    assert.ok(separation(planet.longitude, expected[index].longitude) < 0.011, planet.body);
    assert.ok(planet.house >= 1 && planet.house <= 12, 'placed in the birth chart houses');
  });
  // The Sun advances about a degree for each year.
  assert.ok(Math.abs(separation(progressed.planets[0].longitude, natal.sun.longitude) - 34) < 1.5);
  assert.ok(progressed.aspects.every((aspect) => aspect.orb <= 1));
  assert.equal(secondaryProgressions(natal, new Date(born - DAY)), null);
});

test('the solar return is the latest moment the Sun came back to its birth position', () => {
  const chart = planetaryReturn('Sun', natal, PLACE, AS_OF);
  const at = Date.parse(chart.utcDate);
  assert.ok(separation(longitudeAt('Sun', at), longitudeAt('Sun', born)) < 0.001);
  assert.ok(at <= AS_OF.getTime() && AS_OF.getTime() - at < 366.3 * DAY);
  assert.equal(chart.utcDate.slice(0, 7), '2026-04');
  assert.equal(chart.houses.system, 'placidus');
  assert.ok(chart.ascendant && chart.midheaven && chart.planets.length >= 11);
  // The day before the birthday still belongs to the previous year.
  const earlier = planetaryReturn('Sun', natal, PLACE, new Date('2026-04-10T00:00:00Z'));
  assert.equal(earlier.utcDate.slice(0, 7), '2025-04');
});

test('the lunar return is the latest moment the Moon came back', () => {
  const chart = planetaryReturn('Moon', natal, PLACE, AS_OF);
  const at = Date.parse(chart.utcDate);
  assert.ok(separation(longitudeAt('Moon', at), longitudeAt('Moon', born)) < 0.001);
  assert.ok(at <= AS_OF.getTime() && AS_OF.getTime() - at < 28.5 * DAY);
});

test('returns need an exact birth time and place, and a birth in the past', () => {
  assert.equal(planetaryReturn('Sun', computeNatalChart({ ...BIRTH, birthTime: undefined }), PLACE, AS_OF), null);
  assert.equal(planetaryReturn('Sun', natal, {}, AS_OF), null);
  assert.equal(planetaryReturn('Sun', natal, PLACE, new Date(born + 100 * DAY)), null, 'no return yet');
});

test('midpoints take the shorter way round', () => {
  assert.equal(midpoint(350, 20), 5);
  assert.equal(midpoint(20, 350), 5);
  assert.equal(midpoint(10, 200), 285);
});

test('a composite chart holds the midpoint of every shared body and angle', () => {
  const pair = computeSynastryChart({ ...BIRTH, partner: PARTNER });
  const composite = compositeChart(pair.first.chart, pair.second.chart);
  assert.equal(composite.planets.length, pair.first.chart.planets.length);
  for (const planet of composite.planets) {
    const a = pair.first.chart.planets.find((p) => p.body === planet.body).longitude;
    const b = pair.second.chart.planets.find((p) => p.body === planet.body).longitude;
    assert.ok(separation(planet.longitude, midpoint(a, b)) < 0.011, planet.body);
  }
  const ahead = norm360(composite.ascendant.longitude - composite.midheaven.longitude);
  assert.ok(ahead > 0 && ahead < 180);
  assert.ok(composite.aspects.length > 0);

  const untimed = computeSynastryChart({ ...BIRTH, partner: { birthDate: '1990-11-02' } });
  assert.equal(compositeChart(untimed.first.chart, untimed.second.chart).ascendant, null);
});

const natalReading = { type: 'astrology_natal', question: null, input_data: BIRTH, result_basic: natal };

test('the detailed natal report adds progressions and both returns as of its date', () => {
  const { detailedReport } = generateDetailedReportBundle(natalReading, { asOf: AS_OF });
  const aiPrompt = buildDetailedAiPrompt(natalReading, { asOf: AS_OF });
  for (const text of [
    'SECONDARY PROGRESSIONS', 'As of 2026-11-28', 'Progressed Sun in ', 'SOLAR RETURN', 'The year beginning 2026-04',
    'LUNAR RETURN', 'The month beginning 2026-11',
  ]) {
    assert.ok(detailedReport.includes(text), `report is missing ${text}`);
    assert.ok(aiPrompt.includes(text), `AI prompt is missing ${text}`);
  }
  // Slow planets barely move when progressed, so they are not reported as contacts.
  assert.doesNotMatch(detailedReport, /Progressed (Jupiter|Saturn|Uranus|Neptune|Pluto|Chiron) /);
  assert.equal(detailedReport, generateDetailedReportBundle(natalReading, { asOf: AS_OF }).detailedReport);
  assert.doesNotMatch(generateSimpleReport(natalReading), /PROGRESSIONS|RETURN/, 'paid content only');
});

test('a transit report progresses to the transit date', () => {
  const reading = {
    type: 'astrology_transit', question: null, input_data: BIRTH,
    result_basic: computeTransitChart({ ...BIRTH, transitDate: '2024-06-21' }),
  };
  const { detailedReport } = generateDetailedReportBundle(reading, { asOf: AS_OF });
  assert.ok(detailedReport.includes('As of 2024-06-21'));
  assert.ok(detailedReport.includes('The year beginning 2024-04'));
});

test('a synastry report adds the composite chart', () => {
  const reading = {
    type: 'astrology_synastry', question: null,
    result_basic: computeSynastryChart({ ...BIRTH, partner: PARTNER }),
  };
  const { detailedReport } = generateDetailedReportBundle(reading, { asOf: AS_OF });
  for (const text of ['COMPOSITE CHART', 'Composite Sun in ', 'Composite Ascendant in ']) {
    assert.ok(detailedReport.includes(text), `report is missing ${text}`);
  }
  assert.match(detailedReport, /Composite Mercury in \w+ — it colours the way the two talk things through\./);
  assert.doesNotMatch(detailedReport, /how it (think|value|act)\b/);
  assert.ok(!generateSimpleReport(reading).includes('COMPOSITE'));
});

test('reports say what they cannot calculate, and old charts are left alone', () => {
  const untimed = {
    ...natalReading,
    input_data: { birthDate: '1992-04-18' },
    result_basic: computeNatalChart({ birthDate: '1992-04-18' }),
  };
  const report = generateDetailedReportBundle(untimed, { asOf: AS_OF }).detailedReport;
  assert.ok(report.includes('SECONDARY PROGRESSIONS'));
  assert.ok(report.includes('A solar return needs an exact birth time and place.'));
  const old = {
    type: 'astrology_natal', question: null,
    result_basic: { utcDate: natal.utcDate, sun: { sign: 'Aries', degreeInSign: 28 }, moon: { sign: 'Cancer', degreeInSign: 1 }, ascendant: null, caveats: [] },
  };
  assert.ok(!generateDetailedReportBundle(old, { asOf: AS_OF }).detailedReport.includes('PROGRESSIONS'));
});
