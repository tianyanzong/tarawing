'use strict';
// Runs in its own thread: see utils/passwords.js.
const { parentPort } = require('node:worker_threads');
const bcrypt = require('bcryptjs');

const COST = 10;
const TASKS = {
  hash: ({ password }) => bcrypt.hash(password, COST),
  compare: ({ password, hash }) => bcrypt.compare(password, hash),
};

parentPort.on('message', async ({ id, task, input }) => {
  try {
    parentPort.postMessage({ id, result: await TASKS[task](input) });
  } catch (error) {
    parentPort.postMessage({ id, error: { message: error.message, stack: error.stack } });
  }
});
