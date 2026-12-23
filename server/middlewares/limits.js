'use strict';
// Limits how often one visitor may use a route that anyone can write to or that
// takes work to answer.
const { ah } = require('../utils/http');
const { addressKey } = require('../utils/proxy');
const { allow } = require('../services/rateLimitService');

/**
 * At most `max` requests in the window from one address, and from one account
 * wherever it is used. `name` keeps each limit's count separate; put the limit after
 * the sign-in check, or only the address is counted. `when` leaves requests out.
 */
function limitRequests(name, max, windowMs, { when = () => true } = {}) {
  return ah(async (req, res, next) => {
    if (!when(req)) return next();
    const account = req.user?.id || req.uid;
    const allowed = await allow(`${name}:${addressKey(req.ip || req.socket?.remoteAddress)}`, max, windowMs)
      && (!account || await allow(`${name}:account:${account}`, max, windowMs));
    if (!allowed) return res.status(429).json({ error: 'Too many requests. Please try again later.' });
    next();
  });
}

module.exports = { limitRequests };
