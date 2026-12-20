'use strict';
// Stripe's switch and keys. Only a super admin: the keys can charge customers.
const { Router } = require('express');
const { requireSuper } = require('../../middlewares/auth');
const { validate } = require('../../middlewares/validate');
const { S } = require('../../schemas');
const { checkConnection } = require('../../services/stripeClient');
const settings = require('../../services/stripeSettingsService');
const { ah } = require('../../utils/http');

const router = Router();

router.get('/api/admin/stripe', requireSuper, ah(async (_req, res) => {
  res.json({ data: await settings.getStripeAdminView() });
}));

router.put('/api/admin/stripe', requireSuper, validate(S.stripeSettings), ah(async (req, res) => {
  res.json({ data: await settings.saveStripeSettings(req.body, req.admin) });
}));

// A read-only call that shows the saved key works.
router.post('/api/admin/stripe/check', requireSuper, ah(async (_req, res) => {
  await checkConnection();
  res.json({ data: { ok: true } });
}));

module.exports = router;
