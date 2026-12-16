'use strict';
const { Router } = require('express');
const { requireAdmin, requirePerm, requireSuper } = require('../../middlewares/auth');
const { validate } = require('../../middlewares/validate');
const { S } = require('../../schemas');
const consultations = require('../../services/consultationService');
const { ah } = require('../../utils/http');

const router = Router();

router.get('/api/admin/consultations', requirePerm('consults'), ah(async (_req, res) => {
  res.json({ data: await consultations.listRecent() });
}));

router.get('/api/admin/features', requireAdmin, ah(async (_req, res) => {
  res.json({ data: await consultations.getFeatures() });
}));

router.put('/api/admin/features', requireSuper, validate(S.featureSwitches), ah(async (req, res) => {
  res.json({ data: await consultations.setFeatures(req.body, req.admin) });
}));

router.post('/api/admin/consultations/:id/reply', requirePerm('consults'), validate(S.consultReply), ah(async (req, res) => {
  await consultations.reply(req.params.id, req.body.reply, req.admin);
  res.json({ data: { ok: true } });
}));

module.exports = router;
