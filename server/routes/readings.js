'use strict';
// Free basic draw/chart, no login required. Login required for the report
// pipeline (free simple and detailed reports -> paid Deep Insights).
const { Router } = require('express');
const { optAuth, requireActive } = require('../middlewares/auth');
const { validate } = require('../middlewares/validate');
const { limitRequests } = require('../middlewares/limits');
const { S } = require('../schemas');
const readings = require('../services/readingService');
const dailyCards = require('../services/dailyCardService');
const followUps = require('../services/followUpService');
const { ah, readPage } = require('../utils/http');

const router = Router();
// A PDF is rendered on the request itself and holds up everything else meanwhile.
const exportLimit = limitRequests('export', 20, 10 * 60 * 1000);
// Drawing needs no sign-in and stores a row, so each address has a limit.
const drawLimit = limitRequests('draw', 30, 10 * 60 * 1000);
// These two calculate many charts for one request.
const heavyLimit = limitRequests('draw-heavy', 10, 10 * 60 * 1000, {
  when: (req) => ['astrology_yearly', 'astrology_relationship'].includes(req.body.type),
});
// Writing a report; one reading asks for two or three.
const reportLimit = limitRequests('report', 60, 10 * 60 * 1000);
const dailyLimit = limitRequests('daily', 30, 10 * 60 * 1000);
// Opened by people who were sent a link, often several from one office or school.
const shareLimit = limitRequests('share', 120, 10 * 60 * 1000);
// Asked for by the site's own server, which passes on whose request it was.
const pictureLimit = limitRequests('share-picture', 120, 10 * 60 * 1000);
// Deleting, noting what came of a reading, and ending a share.
const changeLimit = limitRequests('reading-change', 120, 10 * 60 * 1000);

router.post('/api/readings', optAuth, validate(S.createReading), drawLimit, heavyLimit, ah(async (req, res) => {
  res.status(201).json({ data: await readings.createReading(req.body, req.uid || null) });
}));

router.get('/api/readings', requireActive, validate(S.readingsQuery, 'query'), ah(async (req, res) => {
  res.json({ data: await readings.listReadings(req.user.id, readPage(req), req.validQuery) });
}));

router.get('/api/readings/:id', optAuth, ah(async (req, res) => {
  res.json({ data: await readings.getReadingView(req.params.id, req.uid) });
}));

router.delete('/api/readings/:id', requireActive, changeLimit, ah(async (req, res) => {
  await readings.deleteReading(req.params.id, req.user.id);
  res.json({ data: { deleted: true } });
}));

router.get('/api/daily-card', requireActive, validate(S.dailyCardQuery, 'query'), ah(async (req, res) => {
  res.json({ data: await dailyCards.getDailyCard(req.user.id, req.validQuery.date) });
}));

router.post('/api/daily-card', requireActive, validate(S.drawDailyCard), dailyLimit, ah(async (req, res) => {
  res.json({ data: await dailyCards.drawDailyCard(req.user.id, req.body) });
}));

router.put('/api/readings/:id/outcome', requireActive, validate(S.saveOutcome), changeLimit, ah(async (req, res) => {
  res.json({ data: await readings.saveOutcome(req.params.id, req.user.id, req.body.note) });
}));

router.post('/api/readings/:id/simple-report', optAuth, reportLimit, ah(async (req, res) => {
  res.json({ data: await readings.getSimpleReport(req.params.id, req.uid) });
}));

// A visitor may look at the first section of the detailed report; the rest is for accounts.
router.post('/api/readings/:id/detail-preview', optAuth, reportLimit, ah(async (req, res) => {
  res.json({ data: await readings.getDetailPreview(req.params.id, req.uid || null) });
}));

router.post('/api/readings/:id/detail', requireActive, reportLimit, ah(async (req, res) => {
  res.json({ data: await readings.openDetail(req.params.id, req.user.id) });
}));

router.post('/api/readings/:id/follow-up', requireActive, reportLimit, validate(S.askFollowUp), ah(async (req, res) => {
  res.json({ data: await followUps.askFollowUp(req.params.id, req.user.id, req.body.question) });
}));

// Paid reports can be exported independently of their text rendering.
router.get('/api/readings/:id/export-pdf', requireActive, exportLimit, validate(S.exportPdfQuery, 'query'), ah(async (req, res) => {
  const { filename, pdf } = await readings.exportPdf(req.params.id, req.user.id, req.validQuery.tier);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(pdf);
}));

router.post('/api/readings/:id/share', requireActive, reportLimit, ah(async (req, res) => {
  res.json({ data: { shareKey: await readings.shareReading(req.params.id, req.user.id) } });
}));

router.delete('/api/readings/:id/share', requireActive, changeLimit, ah(async (req, res) => {
  await readings.unshareReading(req.params.id, req.user.id);
  res.json({ data: { ok: true } });
}));

router.get('/api/share/:key', shareLimit, ah(async (req, res) => {
  res.json({ data: await readings.getSharedReading(req.params.key) });
}));

router.get('/api/share/:key/picture', pictureLimit, ah(async (req, res) => {
  res.json({ data: await readings.getSharedPicture(req.params.key) });
}));

module.exports = router;
