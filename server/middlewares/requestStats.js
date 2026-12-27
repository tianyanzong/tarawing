'use strict';
const { record } = require('../services/requestStatsService');

// Asked every few seconds by Docker, it would hide what visitors get.
const NOT_COUNTED = new Set(['/api/health']);

/** Counts the request once it is over, also when the visitor left before the answer. */
function countRequests(req, res, next) {
  const start = performance.now();
  res.on('close', () => {
    // Only a route of ours has a name; whatever else was asked for is counted as one.
    const route = req.route?.path;
    if (NOT_COUNTED.has(route)) return;
    record({
      route: route ? `${req.method} ${route}` : '(no route)', status: res.statusCode, ms: performance.now() - start,
    });
  });
  next();
}

module.exports = { countRequests };
