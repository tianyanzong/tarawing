'use strict';
// Limits how often one address may use a route that anyone can write to.
const { ah } = require('../utils/http');
const { allow } = require('../services/rateLimitService');

/**
 * At most `max` requests from one address in the window. `name` keeps each
 * route's count separate.
 */
function limitByAddress(name, max, windowMs) {
  return ah(async (req, res, next) => {
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    if (!(await allow(`${name}:${ip}`, max, windowMs))) {
      return res.status(429).json({ error: 'Too many requests. Please try again later.' });
    }
    next();
  });
}

module.exports = { limitByAddress };
