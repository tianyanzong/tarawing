'use strict';
// Stopping without cutting anybody off: take no new requests, answer the ones that
// are here, then run the steps in order (queued work, workers, the database).
const { logger: appLogger } = require('./logger');

function createShutdown({ server, steps, timeoutMs, exit = process.exit, logger = appLogger }) {
  let stopping = null;
  async function stop(signal) {
    logger.info('Stopping', { signal });
    let code = 0;
    const timer = setTimeout(() => {
      logger.error('Stopped before everything was finished');
      exit(1);
    }, timeoutMs);
    timer.unref();
    await new Promise((resolve) => server.close(resolve));
    for (const step of steps) {
      try {
        await step();
      } catch (err) {
        code = 1;
        logger.error('A step of stopping failed', { err });
      }
    }
    clearTimeout(timer);
    exit(code);
  }
  return (signal) => { stopping ||= stop(signal); return stopping; };
}

module.exports = { createShutdown };
