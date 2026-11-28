'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { DEMO_READINGS } = require('../db/demo-seed-data');
const { computeNatalChart } = require('../services/astrologyService');
const { generateSimpleReport } = require('../services/reportService');

test('demo natal reading matches what the app would compute for its birth data', () => {
  const natal = DEMO_READINGS.find((reading) => reading.type === 'astrology_natal');
  const expected = computeNatalChart(natal.inputData);

  assert.deepEqual(natal.resultBasic, expected);
  assert.equal(natal.simpleReport, generateSimpleReport({
    type: natal.type, question: natal.question, result_basic: expected,
  }));
});
