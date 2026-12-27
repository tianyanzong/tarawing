'use strict';
// Dashboard statistics and the audit/monitor stream.
const { Router } = require('express');
const { requireAdmin, requirePerm } = require('../../middlewares/auth');
const { validate } = require('../../middlewares/validate');
const { S } = require('../../schemas');
const overview = require('../../services/adminOverviewService');
const aiUsage = require('../../services/aiUsageService');
const requestStats = require('../../services/requestStatsService');
const { ah } = require('../../utils/http');

const router = Router();

router.get('/api/admin/stats', requireAdmin, ah(async (req, res) => {
  res.json({ data: await overview.getStatsFor(req.admin) });
}));

router.get('/api/admin/setup', requirePerm('settings'), ah(async (_req, res) => {
  res.json({ data: await overview.getSetup() });
}));

router.get('/api/admin/ai-usage', requirePerm('settings'), validate(S.aiUsageQuery, 'query'), ah(async (req, res) => {
  res.json({ data: await aiUsage.getSummary(req.validQuery.days) });
}));

router.get('/api/admin/audit-logs', requirePerm('settings'), ah(async (_req, res) => {
  res.json({ data: await overview.listAuditLogs() });
}));

router.get('/api/admin/monitor', requirePerm('settings'), validate(S.monitorQuery, 'query'), ah(async (req, res) => {
  res.json({ data: await overview.getMonitor(req.validQuery) });
}));

router.get('/api/admin/request-stats', requirePerm('settings'), validate(S.requestStatsQuery, 'query'), ah(async (req, res) => {
  res.json({ data: await requestStats.getRequestStats(req.validQuery.days) });
}));

module.exports = router;
