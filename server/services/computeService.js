'use strict';
// Work that takes long enough to be felt (year charts and, above all, PDFs) is done in worker
// threads, so the requests of everyone else are not held up by it.
const os = require('node:os');
const path = require('node:path');
const { HttpError } = require('../utils/http');
const { logger } = require('../utils/logger');
const { createWorkerPool } = require('../utils/workerPool');

const pool = createWorkerPool({
  file: path.join(__dirname, '..', 'workers', 'compute.js'),
  // Two at most: each holds its own copy of the PDF fonts. One processor is left for requests.
  size: Math.min(2, Math.max(1, os.availableParallelism() - 1)),
  maxQueue: 20,
  timeoutMs: 30000,
});

async function run(task, input) {
  try {
    return await pool.run(task, input);
  } catch (err) {
    if (!['POOL_BUSY', 'POOL_TIMEOUT'].includes(err.code)) throw err;
    logger.warn('Calculation refused or stopped', { task, code: err.code });
    throw new HttpError(503, 'The site is busy right now. Please try again in a moment.');
  }
}

const yearChart = (input) => run('yearChart', input);
const relationshipChart = (input) => run('relationshipChart', input);
/** The finished PDF. Not kept: it is a customer's report. */
const renderPdf = async (input) => Buffer.from(await run('pdf', input));

module.exports = { closeWorkers: pool.close, relationshipChart, renderPdf, yearChart };
