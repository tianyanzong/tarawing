'use strict';
// Counts a page view. Always answers 204: a visitor never waits on, or sees, it.
const { Router } = require('express');
const { optAuth, rateLimit } = require('../middlewares/auth');
const { validate } = require('../middlewares/validate');
const { S } = require('../schemas');
const visits = require('../services/visitService');
const { ah } = require('../utils/http');
const { addressKey } = require('../utils/proxy');
const { logger } = require('../utils/logger');

const router = Router();

router.post('/api/track', optAuth, validate(S.track), ah(async (req, res) => {
  const optedOut = req.headers.dnt === '1' || req.headers['sec-gpc'] === '1';
  const ip = req.ip || req.socket?.remoteAddress || 'unknown';
  if (!optedOut && await rateLimit(`track:${addressKey(ip)}`, 120, 10 * 60 * 1000)) {
    try {
      await visits.record({
        path: req.body.path,
        referrer: req.body.referrer,
        ip,
        userAgent: String(req.headers['user-agent'] || ''),
        host: req.headers['x-forwarded-host'] || req.headers.host,
        signedIn: !!req.uid,
      });
    } catch (err) {
      logger.error('Could not record a page view', { err });
    }
  }
  res.status(204).end();
}));

module.exports = router;
