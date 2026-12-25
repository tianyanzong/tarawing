'use strict';
// Visitor statistics for the admin dashboard.
const { Router } = require('express');
const { requirePerm } = require('../../middlewares/auth');
const { validate } = require('../../middlewares/validate');
const { S } = require('../../schemas');
const visits = require('../../services/visitService');
const { ah } = require('../../utils/http');

const router = Router();

router.get('/api/admin/visitors/summary', requirePerm('settings'), validate(S.visitorsQuery, 'query'), ah(async (req, res) => {
  res.json({ data: await visits.getSummary(req.validQuery.days) });
}));

router.get('/api/admin/visitors/recent', requirePerm('settings'), ah(async (_req, res) => {
  res.json({ data: await visits.getRecent() });
}));

module.exports = router;
