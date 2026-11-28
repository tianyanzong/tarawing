'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
const test = require('node:test');
const assert = require('node:assert/strict');
const { categoryOf } = serverRequire('./data/categories');
const { computeSynastryChart } = serverRequire('./domain/astrology/synastry');
const { computeTransitChart } = serverRequire('./domain/astrology/transit');
const { buildPrompt } = serverRequire('./services/aiReading');
const { getPdfReportContent } = serverRequire('./services/pdfService');
const { generateDetailedReportBundle, generateSimpleReport } = serverRequire('./services/reportService');
const { shareableResult } = serverRequire('./services/shareService');

const BIRTH = { birthDate: '1992-04-18', birthTime: '08:30', latitude: -33.8688, longitude: 151.2093 };
const PARTNER = { birthDate: '1990-11-02', birthTime: '17:45', latitude: 51.5072, longitude: -0.1276, name: 'Ben' };

const transit = {
  type: 'astrology_transit',
  question: 'What should I focus on at work?',
  result_basic: computeTransitChart({ ...BIRTH, transitDate: '2024-06-21' }),
};
const synastry = {
  type: 'astrology_synastry',
  question: null,
  result_basic: computeSynastryChart({ ...BIRTH, name: 'Ada', partner: PARTNER }),
};

test('the new types are priced in their own categories', () => {
  assert.equal(categoryOf('astrology_transit'), 'transit');
  assert.equal(categoryOf('astrology_synastry'), 'synastry');
  assert.equal(categoryOf('astrology_natal'), 'astrology');
});

test('transit reports name the tightest transit in every tier', () => {
  const tightest = transit.result_basic.aspects[0];
  const phrase = `Transiting ${tightest.a} ${tightest.type} natal ${tightest.b}`;
  assert.ok(generateSimpleReport(transit).includes(phrase));

  const { detailedReport, aiPrompt } = generateDetailedReportBundle(transit);
  for (const text of ['TRANSIT GUIDANCE', phrase, '2024-06-21', 'IMPORTANT BOUNDARY', 'NEXT 7 DAYS']) {
    assert.ok(detailedReport.includes(text), `report is missing ${text}`);
  }
  for (const text of ['Birth chart:', '- Sun: Aries', 'Transits on 2024-06-21:', phrase]) {
    assert.ok(aiPrompt.includes(text), `AI prompt is missing ${text}`);
    assert.ok(buildPrompt({ type: transit.type, chart: transit.result_basic }).includes(text), `provider prompt is missing ${text}`);
  }
});

test('synastry reports name both people and never score the pair', () => {
  const tightest = synastry.result_basic.aspects[0];
  const phrase = `Ada's ${tightest.a} ${tightest.type} Ben's ${tightest.b}`;
  assert.ok(generateSimpleReport(synastry).includes(phrase));

  const { detailedReport, aiPrompt } = generateDetailedReportBundle(synastry);
  for (const text of ['SYNASTRY GUIDANCE', phrase, "falls in Ben's house", 'IMPORTANT BOUNDARY']) {
    assert.ok(detailedReport.includes(text), `report is missing ${text}`);
  }
  for (const text of ["Ada's chart:", "Ben's chart:", phrase, 'Do not score compatibility']) {
    assert.ok(aiPrompt.includes(text), `AI prompt is missing ${text}`);
  }
  assert.doesNotMatch(detailedReport, /compatibility score|\d+% (match|compatible)/i);
});

test('PDFs are titled for the new categories', () => {
  const reading = { detailed_report: 'text', question: null };
  assert.match(getPdfReportContent(reading, 'transit').title, /Transits/);
  assert.match(getPdfReportContent(reading, 'synastry').title, /Synastry/);
});

test('shared results carry no birth instant or time zone', () => {
  for (const reading of [transit, synastry]) {
    const shared = JSON.stringify(shareableResult(reading.type, reading.result_basic));
    assert.doesNotMatch(shared, /utcDate|timeZone|offsetMinutes|Australia|Europe|1992-04|1990-11/, reading.type);
    assert.match(shared, /aspects/);
  }
  assert.equal(shareableResult(transit.type, transit.result_basic).transit.date, '2024-06-21');
  // The stored reading is left untouched, and other types are unchanged.
  assert.ok(synastry.result_basic.first.chart.utcDate);
  const cards = { cards: [] };
  assert.equal(shareableResult('tarot', cards), cards);
});

test('a shared natal reading hides the birth instant and time zone', () => {
  const { computeNatalChart } = serverRequire('./domain/astrology/chart');
  const natal = computeNatalChart(BIRTH);
  const shared = shareableResult('astrology_natal', natal);
  assert.doesNotMatch(JSON.stringify(shared), /utcDate|timeZone|offsetMinutes|Australia|1992-04/);
  assert.deepEqual(shared.planets, natal.planets);
  assert.deepEqual(shared.houses, natal.houses);
  assert.ok(natal.utcDate && natal.time, 'the stored reading is left untouched');
  // Charts saved in the old shape carry the instant too.
  assert.deepEqual(shareableResult('astrology_natal', { utcDate: '1992-04-17T22:30:00.000Z', sun: { sign: 'Aries' } }), { sun: { sign: 'Aries' } });
});
