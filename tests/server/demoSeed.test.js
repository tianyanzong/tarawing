'use strict';
// Tests live outside server/, so modules resolve from the server package.
const serverRequire = require('node:module').createRequire(
  require('node:path').join(__dirname, '..', '..', 'server', 'package.json'),
);
const test = require('node:test');
const assert = require('node:assert/strict');
const { DEMO_READINGS } = serverRequire('./db/demo-seed-data');
const { computeNatalChart } = serverRequire('./services/astrologyService');
const { generateSimpleReport } = serverRequire('./services/reportService');

test('demo natal reading matches what the app would compute for its birth data', () => {
  const natal = DEMO_READINGS.find((reading) => reading.type === 'astrology_natal');
  const expected = computeNatalChart(natal.inputData);

  assert.deepEqual(natal.resultBasic, expected);
  assert.equal(natal.simpleReport, generateSimpleReport({
    type: natal.type, question: natal.question, result_basic: expected,
  }));
});
