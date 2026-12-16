'use strict';
// Public, read-only content.
const { Router } = require('express');
const consultations = require('../services/consultationService');
const content = require('../services/contentService');
const settings = require('../services/settingsService');
const { ah } = require('../utils/http');

const router = Router();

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
