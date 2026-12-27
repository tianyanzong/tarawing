'use strict';
const { logger, loggedPath } = require('./logger');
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

// A duplicate that got past the check before it: two requests arrived together,
// or an article was saved under a slug already in use.
const TAKEN = {
  users_email_key: 'An account with this email already exists.',
  admins_username_key: 'That username is already taken.',
  articles_slug_key: 'Another article already uses this slug.',
  idx_orders_one_pending_report: 'There is already an unpaid order for this report.',
  idx_orders_one_pending_membership: 'There is already an unpaid order for this membership.',
  idx_promo_codes_code: 'That code is already in use.',
  idx_refund_requests_order: 'You have already asked for a refund of this order.',
};

// What `pg` says when no connection could be had in time. It gives these no code.
const NO_CONNECTION = new Set(['timeout exceeded when trying to connect', 'Connection terminated due to connection timeout']);

function errorHandler(err, req, res, _next) {
  if (err instanceof HttpError) {
    const body = { error: err.message };
    if (err.details) body.details = err.details;
    return res.status(err.status).json(body);
  }
  if (err.code === '23505' && Object.hasOwn(TAKEN, err.constraint)) {
    return res.status(409).json({ error: TAKEN[err.constraint] });
  }
  // Express could not decode a part of the address, such as `%zz`.
  if (err instanceof URIError && err.status === 400) {
    return res.status(400).json({ error: 'That address could not be read.' });
  }
  // The body reader's own refusals: too large, or not JSON.
  if (typeof err.type === 'string' && err.status >= 400 && err.status < 500) {
    const message = err.status === 413 ? 'That request is too large.' : 'The request could not be read.';
    return res.status(err.status).json({ error: message });
  }
  logger.error('Unhandled error', { err, reqId: req.reqId, path: loggedPath(req.path) });
  if (NO_CONNECTION.has(err.message)) {
    return res.status(503).set('Retry-After', '5').json({ error: 'The site is very busy right now. Please try again in a moment.' });
  }
  res.status(500).json({ error: 'Internal server error.' });
}

module.exports = { HttpError, ah, errorHandler, readPage };
