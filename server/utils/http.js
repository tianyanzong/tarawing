'use strict';
const { logger } = require('./logger');
const { parsePagination } = require('./pagination');

/** Forwards a rejected async handler to the Express error handler. */
const ah = (fn) => (req, res, next) => fn(req, res, next).catch(next);

/** An expected failure whose status and message are safe to send to the client. */
class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.details = details;
  }
}

/** Parses `limit`/`cursor` from the query string, rejecting a malformed cursor. */
function readPage(req) {
  const page = parsePagination(req.query);
  if (page.error) throw new HttpError(400, page.error);
  return page;
}

function errorHandler(err, req, res, _next) {
  if (err instanceof HttpError) {
    const body = { error: err.message };
    if (err.details) body.details = err.details;
    return res.status(err.status).json(body);
  }
  // The body reader's own refusals: too large, or not JSON.
  if (typeof err.type === 'string' && err.status >= 400 && err.status < 500) {
    const message = err.status === 413 ? 'That request is too large.' : 'The request could not be read.';
    return res.status(err.status).json({ error: message });
  }
  logger.error('Unhandled error', { err, reqId: req.reqId, path: req.path });
  res.status(500).json({ error: 'Internal server error.' });
}

module.exports = { HttpError, ah, errorHandler, readPage };
