'use strict';
// Free basic draw/chart, no login required. Login required for the report
// pipeline (free simple and detailed reports -> paid Deep Insights).
const { Router } = require('express');
const { optAuth, requireActive } = require('../middlewares/auth');
const { validate } = require('../middlewares/validate');
const { limitByAddress } = require('../middlewares/limits');
const { S } = require('../schemas');
const readings = require('../services/readingService');
const dailyCards = require('../services/dailyCardService');
const followUps = require('../services/followUpService');
const { ah, readPage } = require('../utils/http');

const router = Router();
// A PDF is rendered on the request itself and holds up everything else meanwhile.
const exportLimit = limitByAddress('export', 20, 10 * 60 * 1000);
// Drawing needs no sign-in and stores a row, so each address has a limit.
const drawLimit = limitByAddress('draw', 30, 10 * 60 * 1000);

router.post('/api/readings', optAuth, validate(S.createReading), drawLimit, ah(async (req, res) => {
  res.status(201).json({ data: await readings.createReading(req.body, req.uid || null) });
}));

router.get('/api/readings', requireActive, ah(async (req, res) => {
  res.json({ data: await readings.listReadings(req.user.id, readPage(req)) });
}));

router.get('/api/readings/:id', optAuth, ah(async (req, res) => {
  res.json({ data: await readings.getReadingView(req.params.id, req.uid) });
}));

router.delete('/api/readings/:id', requireActive, ah(async (req, res) => {
  await readings.deleteReading(req.params.id, req.user.id);
  res.json({ data: { deleted: true } });
}));

router.get('/api/daily-card', requireActive, validate(S.dailyCardQuery, 'query'), ah(async (req, res) => {
  res.json({ data: await dailyCards.getDailyCard(req.user.id, req.query.date) });
}));

router.post('/api/daily-card', requireActive, validate(S.drawDailyCard), ah(async (req, res) => {
  res.json({ data: await dailyCards.drawDailyCard(req.user.id, req.body) });
}));

router.put('/api/readings/:id/outcome', requireActive, validate(S.saveOutcome), ah(async (req, res) => {
  res.json({ data: await readings.saveOutcome(req.params.id, req.user.id, req.body.note) });
}));

router.post('/api/readings/:id/simple-report', optAuth, ah(async (req, res) => {
  res.json({ data: await readings.getSimpleReport(req.params.id, req.uid) });
}));

// A visitor may look at the first section of the detailed report; the rest is for accounts.
router.post('/api/readings/:id/detail-preview', optAuth, ah(async (req, res) => {
  res.json({ data: await readings.getDetailPreview(req.params.id, req.uid || null) });
}));

router.post('/api/readings/:id/detail', requireActive, ah(async (req, res) => {
  res.json({ data: await readings.openDetail(req.params.id, req.user.id) });
}));

router.post('/api/readings/:id/follow-up', requireActive, validate(S.askFollowUp), ah(async (req, res) => {
  res.json({ data: await followUps.askFollowUp(req.params.id, req.user.id, req.body.question) });
}));

// Paid reports can be exported independently of their text rendering.
router.get('/api/readings/:id/export-pdf', requireActive, exportLimit, validate(S.exportPdfQuery, 'query'), ah(async (req, res) => {
  const pdf = await readings.preparePdfExport(req.params.id, req.user.id, req.query.tier);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${pdf.filename}"`);
  pdf.render().pipe(res);
}));

router.post('/api/readings/:id/share', requireActive, ah(async (req, res) => {
  res.json({ data: { shareKey: await readings.shareReading(req.params.id, req.user.id) } });
}));

router.delete('/api/readings/:id/share', requireActive, ah(async (req, res) => {
  await readings.unshareReading(req.params.id, req.user.id);
  res.json({ data: { ok: true } });
}));

router.get('/api/share/:key', ah(async (req, res) => {
  res.json({ data: await readings.getSharedReading(req.params.key) });
}));

module.exports = router;
