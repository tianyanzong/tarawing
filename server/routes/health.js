'use strict';
const { Router } = require('express');
const health = require('../services/healthService');
const { ah } = require('../utils/http');

const router = Router();

router.get('/api/health', ah(async (_req, res) => {
  res.json({ data: await health.checkHealth() });
}));

module.exports = router;
