'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
// The chart wheel drawn in a PDF. Its geometry is a copy of the page's
// (client/features/astrology/wheelGeometry.ts); these cases are the same as
// tests/client/wheelGeometry.test.ts so that the two cannot drift apart.
const assert = require('node:assert/strict');
const test = require('node:test');
const { arcDistance, pointAt, spreadLabels, wheelModel } = serverRequire('./domain/astrology/wheel');
const { computeNatalChart, computeSynastryChart, computeTransitChart, computeYearChart } = serverRequire('./services/astrologyService');
const { renderReportPdf } = serverRequire('./services/pdfService');

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} is not ${expected}`);

test('the anchor longitude sits on the left and the zodiac runs anticlockwise', () => {
  const at = (longitude) => pointAt(longitude, 100, 50, 200);
  near(at(100).x, 150); near(at(100).y, 200);
  near(at(190).x, 200); near(at(190).y, 250);
  near(at(280).x, 250); near(at(280).y, 200);
  near(at(10).x, 200); near(at(10).y, 150);
});

function assertSpaced(labels, minGap) {
  for (let i = 0; i < labels.length; i += 1) {
    for (let j = i + 1; j < labels.length; j += 1) {
      assert.ok(arcDistance(labels[i], labels[j]) >= minGap - 0.05, `${labels[i]} and ${labels[j]}`);
    }
  }
}

test('labels are left alone when apart and spread in order when bunched', () => {
  assert.deepEqual(spreadLabels([10, 100, 200], 9), [10, 100, 200]);
  assert.deepEqual(spreadLabels([], 9), []);
  const bunched = spreadLabels([100, 100, 101, 250], 9);
  assertSpaced(bunched, 9);
  assert.ok(bunched[0] < bunched[1] && bunched[1] < bunched[2]);
  near(bunched[3], 250);
  const across = spreadLabels([1, 358], 9);
  assertSpaced(across, 9);
  assert.ok(arcDistance(across[0], 1) < 6 && arcDistance(across[1], 358) < 6);
  assertSpaced(spreadLabels(Array.from({ length: 50 }, () => 5), 10), 360 / 50);
});

const BIRTH = { birthDate: '1992-04-18', birthTime: '09:30', latitude: 30.667, longitude: 104.067, timeZone: 'Asia/Shanghai' };
const OTHER = { name: 'Lin', birthDate: '1990-11-02', birthTime: '18:10', latitude: 51.5, longitude: -0.12, timeZone: 'Europe/London' };

test('each kind of chart gives the wheel its rings', () => {
  const natal = computeNatalChart(BIRTH);
  assert.equal(wheelModel(natal).chart, natal);
  assert.equal(wheelModel(natal).outer, undefined);

  const year = computeYearChart({ ...BIRTH, year: 2027 });
  assert.equal(wheelModel(year).chart, year.natal);

  const transit = computeTransitChart({ ...BIRTH, transitDate: '2027-01-01' });
  const moving = wheelModel(transit);
  assert.equal(moving.chart, transit.natal);
  assert.equal(moving.outer.planets, transit.transit.planets);
  // A transit aspect runs from the moving body (a) to the birth chart (b).
  assert.deepEqual([moving.outer.aspects[0].outer, moving.outer.aspects[0].inner], [transit.aspects[0].a, transit.aspects[0].b]);

  const pair = computeSynastryChart({ ...BIRTH, partner: OTHER });
  const two = wheelModel(pair);
  assert.equal(two.chart, pair.first.chart);
  assert.equal(two.outer.ascendant, pair.second.chart.ascendant);
  assert.deepEqual([two.outer.aspects[0].inner, two.outer.aspects[0].outer], [pair.aspects[0].a, pair.aspects[0].b]);
});

test('anything without planets has no wheel', () => {
  assert.equal(wheelModel(null), null);
  assert.equal(wheelModel({ cards: [] }), null);
  assert.equal(wheelModel({ kind: 'personal' }), null);
  assert.equal(wheelModel({ sun: {}, moon: {}, ascendant: null }), null);
});

function pdfBytes(reading) {
  return new Promise((resolve, reject) => {
    const parts = [];
    const doc = renderReportPdf(reading, 'astrology', 'detail');
    doc.on('data', (part) => parts.push(part));
    doc.on('end', () => resolve(Buffer.concat(parts)));
    doc.on('error', reject);
  });
}

test('a chart reading prints the wheel with its symbols, a card reading does not', async () => {
  const base = { type: 'astrology_natal', question: null, created_at: '2026-12-18T00:00:00.000Z', detailed_report: '== Summary ==\nA chart.' };
  const withChart = await pdfBytes({ ...base, result_basic: computeNatalChart(BIRTH) });
  assert.match(withChart.toString('latin1'), /NotoSansSymbols/);
  const plain = await pdfBytes({ ...base, result_basic: { cards: [] } });
  assert.doesNotMatch(plain.toString('latin1'), /NotoSansSymbols/);
  const paired = await pdfBytes({ ...base, type: 'astrology_synastry', result_basic: computeSynastryChart({ ...BIRTH, partner: OTHER }) });
  assert.match(paired.toString('latin1'), /NotoSansSymbols/);
});
