'use strict';
const { Router } = require('express');
const { requirePerm } = require('../../middlewares/auth');
const consultations = require('../../services/consultationService');
const { ah } = require('../../utils/http');

const router = Router();

router.get('/api/admin/consultations', requirePerm('consults'), ah(async (_req, res) => {
  res.json({ data: await consultations.listRecent() });
}));

router.post('/api/admin/consultations/:id/reply', requirePerm('consults'), ah(async (req, res) => {
  await consultations.reply(req.params.id, req.body?.reply || '');
  res.json({ data: { ok: true } });
}));

module.exports = router;
