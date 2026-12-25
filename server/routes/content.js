'use strict';
// Public, read-only content.
const { Router } = require('express');
const { limitRequests } = require('../middlewares/limits');
const { validate } = require('../middlewares/validate');
const { S } = require('../schemas');
const consultations = require('../services/consultationService');
const content = require('../services/contentService');
const places = require('../services/placeService');
const settings = require('../services/settingsService');
const { ah } = require('../utils/http');

const router = Router();
// One search per keystroke after a pause, so a form uses a handful.
const placeLimit = limitRequests('places', 120, 10 * 60 * 1000);

router.get('/api/places', placeLimit, validate(S.placeQuery, 'query'), ah(async (req, res) => {
  res.json({ data: await places.findPlaces(req.validQuery.q) });
}));

router.get('/api/library', ah(async (_req, res) => {
  res.json({ data: await content.listPublishedArticles() });
}));

router.get('/api/library/:slug', ah(async (req, res) => {
  res.json({ data: await content.getPublishedArticle(req.params.slug) });
}));

router.get('/api/faq', ah(async (_req, res) => {
  res.json({ data: await content.listPublishedFaq() });
}));

router.get('/api/settings', ah(async (_req, res) => {
  res.json({ data: { ...await settings.getPublicSettings(), ...await consultations.getFeatures() } });
}));

router.get('/api/payment-methods', ah(async (_req, res) => {
  res.json({ data: await settings.getPaymentMethods() });
}));

// An address always shows the same image, so browsers may keep it.
router.get('/api/payment-images/:id', ah(async (req, res) => {
  const { mime, data } = await settings.getPaymentImage(req.params.id);
  res.set({ 'Content-Type': mime, 'Cache-Control': 'public, max-age=31536000, immutable' }).send(data);
}));

module.exports = router;
