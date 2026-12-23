'use strict';
// The slow calculations run beside the server, not in the way of other requests.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
const assert = require('node:assert/strict');
const test = require('node:test');
const astrology = serverRequire('./services/astrologyService');
const { closeWorkers, relationshipChart, renderPdf, yearChart } = serverRequire('./services/computeService');

test.after(() => closeWorkers());

const PERSON = {
  birthDate: '1990-06-15', birthTime: '08:30', latitude: -33.87, longitude: 151.21, transitDate: '2027-01-01',
};
const PARTNER = { birthDate: '1988-02-03', birthTime: '04:10', latitude: 31.2, longitude: 121.4 };
const READING = {
  id: 'rd_1', type: 'gypsy_cross', status: 'detail_unpaid', question: '我今年的工作怎么样？',
  created_at: '2026-12-01T00:00:00.000Z', detailed_report: '== 总览 ==\n一切都在变化。', detailed_report_doc: null,
  result_basic: { cards: [{ position: 'Present', card: { deck: 'tarot', name: 'The Fool', id: 'major_00' } }] },
};

/** How often other work got a turn while `job` ran. */
async function turnsDuring(job) {
  let turns = 0;
  const timer = setInterval(() => { turns += 1; }, 5);
  try { return { result: await job(), turns }; } finally { clearInterval(timer); }
}

test('a year chart is the same as before, and others are served meanwhile', async () => {
  const { result, turns } = await turnsDuring(() => yearChart(PERSON));
  assert.ok(turns >= 5, `only ${turns} turns`);
  assert.deepEqual(result, astrology.computeYearChart(PERSON));
});

test('a relationship chart is the same as before', async () => {
  const input = { ...PERSON, partner: PARTNER };
  assert.deepEqual(await relationshipChart(input), astrology.computeRelationshipChart(input));
});

test('a PDF comes back whole, and others are served meanwhile', async () => {
  const { result, turns } = await turnsDuring(() => renderPdf({ reading: READING, category: 'spreads', tier: 'detail', template: null }));
  assert.ok(Buffer.isBuffer(result));
  assert.equal(result.subarray(0, 5).toString('latin1'), '%PDF-');
  assert.match(result.subarray(-8).toString('latin1'), /%%EOF/);
  assert.ok(turns >= 5, `only ${turns} turns`);
});
