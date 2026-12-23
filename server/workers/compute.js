'use strict';
// Runs in its own thread: see services/computeService.js.
const { parentPort } = require('node:worker_threads');
const { computeRelationshipChart, computeYearChart } = require('../services/astrologyService');
const { loadCardPictures, renderReportPdf } = require('../services/pdfService');

async function pdf({ reading, category, tier, template }) {
  const chunks = [];
  for await (const chunk of renderReportPdf(reading, category, tier, template, await loadCardPictures(reading))) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

const TASKS = { yearChart: computeYearChart, relationshipChart: computeRelationshipChart, pdf };

parentPort.on('message', async ({ id, task, input }) => {
  try {
    parentPort.postMessage({ id, result: await TASKS[task](input) });
  } catch (error) {
    parentPort.postMessage({ id, error: { message: error.message, stack: error.stack } });
  }
});
