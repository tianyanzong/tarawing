'use strict';
// Public, read-only content.
const { Router } = require('express');
const { limitByAddress } = require('../middlewares/limits');
const { validate } = require('../middlewares/validate');
const { S } = require('../schemas');
const consultations = require('../services/consultationService');
const content = require('../services/contentService');
const places = require('../services/placeService');
const settings = require('../services/settingsService');
const { ah } = require('../utils/http');

const router = Router();
// One search per keystroke after a pause, so a form uses a handful.
const placeLimit = limitByAddress('places', 120, 10 * 60 * 1000);

router.get('/api/places', placeLimit, validate(S.placeQuery, 'query'), ah(async (req, res) => {
  res.json({ data: await places.findPlaces(req.query.q) });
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

module.exports = router;
