'use strict';
// A worker for the pool's own tests: each task does one thing the pool must handle.
const { parentPort, threadId } = require('node:worker_threads');

const TASKS = {
  thread: () => threadId,
  echo: (input) => input,
  fail: () => { throw new Error('no such luck'); },
  spin: (ms) => { const end = Date.now() + ms; while (Date.now() < end); return 'done'; },
  exit: () => process.exit(3),
};

parentPort.on('message', async ({ id, task, input }) => {
  try {
    parentPort.postMessage({ id, result: await TASKS[task](input) });
  } catch (error) {
    parentPort.postMessage({ id, error: { message: error.message, stack: error.stack } });
  }
});
