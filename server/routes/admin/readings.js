'use strict';
// Readings review and the Deep Insights queue.
const { Router } = require('express');
const { requirePerm } = require('../../middlewares/auth');
const { validate } = require('../../middlewares/validate');
const { S } = require('../../schemas');
const readings = require('../../services/adminReadingService');
const deepInsights = require('../../services/deepInsightsService');
const followUps = require('../../services/followUpService');
const { ah, readPage } = require('../../utils/http');

const router = Router();
const canWriteReports = requirePerm(['readings', 'orders']);

router.get('/api/admin/readings', requirePerm('readings'), ah(async (req, res) => {
  const { limit, cursor } = readPage(req);
  res.json({ data: await readings.listReadingsForAdmin({ type: req.query.type || '', limit, cursor }) });
}));

router.get('/api/admin/readings/:id', requirePerm('readings'), ah(async (req, res) => {
  res.json({ data: await readings.getReadingForAdmin(req.params.id) });
}));

// Paid Deep Insights orders whose report hasn't been written yet — either
// because auto-generation is off, or the configured AI providers failed.
router.get('/api/admin/deep-insights-queue', canWriteReports, ah(async (_req, res) => {
  res.json({ data: await deepInsights.listQueue() });
}));

router.post('/api/admin/readings/:id/deep-insights/generate-ai', canWriteReports, ah(async (req, res) => {
  res.status(202).json({ data: await deepInsights.generateForAdmin(req.params.id) });
}));

router.post('/api/admin/readings/:id/deep-insights/save-draft', canWriteReports, validate(S.saveAiText), ah(async (req, res) => {
  await deepInsights.saveDraft(req.params.id, req.body.text);
  res.json({ data: { ok: true } });
}));

// Publishing: the customer sees this text.
router.post('/api/admin/readings/:id/deep-insights/save-manual', canWriteReports, validate(S.saveAiText), ah(async (req, res) => {
  await deepInsights.publishReport(req.params.id, req.body.text, req.admin);
  res.json({ data: { ok: true } });
}));

router.post('/api/admin/readings/:id/follow-up/generate-ai', canWriteReports, ah(async (req, res) => {
  res.status(202).json({ data: await followUps.generateAnswer(req.params.id) });
}));

// How an AI draft started above is getting on.
router.get('/api/admin/readings/:id/generation/:jobId', canWriteReports, ah(async (req, res) => {
  res.json({ data: await deepInsights.generationStatus(req.params.id, req.params.jobId) });
}));

router.post('/api/admin/readings/:id/follow-up/save-draft', canWriteReports, validate(S.saveAiText), ah(async (req, res) => {
  await followUps.saveAnswerDraft(req.params.id, req.body.text);
  res.json({ data: { ok: true } });
}));

// Publishing: the customer sees this answer.
router.post('/api/admin/readings/:id/follow-up/save-manual', canWriteReports, validate(S.saveAiText), ah(async (req, res) => {
  await followUps.publishAnswer(req.params.id, req.body.text, req.admin);
  res.json({ data: { ok: true } });
}));

router.post('/api/admin/readings/:id/notes', requirePerm('readings'), validate(S.readingNotes), ah(async (req, res) => {
  await readings.saveNotes(req.params.id, req.body.notes);
  res.json({ data: { ok: true } });
}));

module.exports = router;
