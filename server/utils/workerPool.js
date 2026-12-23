'use strict';
// A few long-lived threads for calculations too slow to do between requests.
const { Worker } = require('node:worker_threads');

const failure = (code, message) => Object.assign(new Error(message), { code });

/**
 * `run(task, input)` sends work to the module `file`, which answers each
 * `{ id, task, input }` with `{ id, result }` or `{ id, error }`. A worker does one
 * thing at a time; `maxQueue` more may wait. Work over `timeoutMs` is stopped with
 * its worker, which is replaced when next needed.
 */
function createWorkerPool({ file, size, maxQueue, timeoutMs }) {
  const workers = new Set();
  const waiting = [];
  let lastId = 0;

  function settle(entry, method, value) {
    const { job } = entry;
    if (!job) return;
    clearTimeout(job.timer);
    entry.job = null;
    // An idle worker does not keep the process alive.
    entry.worker.unref();
    job[method](value);
  }

  function retire(entry, error) {
    workers.delete(entry);
    settle(entry, 'reject', error);
    next();
  }

  function start() {
    const entry = { worker: new Worker(file), job: null };
    workers.add(entry);
    entry.worker.on('message', ({ id, result, error }) => {
      if (entry.job?.id !== id) return;
      if (error) settle(entry, 'reject', Object.assign(new Error(error.message), { stack: error.stack }));
      else settle(entry, 'resolve', result);
      next();
    });
    entry.worker.on('error', (error) => retire(entry, error));
    entry.worker.on('exit', () => retire(entry, failure('POOL_STOPPED', 'The worker stopped before it finished.')));
    return entry;
  }

  function assign(entry, job) {
    entry.job = job;
    entry.worker.ref();
    job.timer = setTimeout(() => {
      settle(entry, 'reject', failure('POOL_TIMEOUT', `"${job.task}" took longer than ${timeoutMs} ms.`));
      workers.delete(entry);
      entry.worker.terminate();
      next();
    }, timeoutMs);
    try {
      entry.worker.postMessage({ id: job.id, task: job.task, input: job.input });
    } catch (error) {
      settle(entry, 'reject', error);
      next();
    }
  }

  function next() {
    while (waiting.length) {
      const idle = [...workers].find((entry) => !entry.job) || (workers.size < size ? start() : null);
      if (!idle) return;
      assign(idle, waiting.shift());
    }
  }

  function run(task, input) {
    const busy = [...workers].filter((entry) => entry.job).length;
    if (busy >= size && waiting.length >= maxQueue) {
      return Promise.reject(failure('POOL_BUSY', 'Too much work is waiting.'));
    }
    return new Promise((resolve, reject) => {
      lastId += 1;
      waiting.push({ id: lastId, task, input, resolve, reject });
      next();
    });
  }

  const close = () => Promise.all([...workers].map((entry) => entry.worker.terminate()));

  return { close, run };
}

module.exports = { createWorkerPool };
