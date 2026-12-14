'use strict';
// Contact / ask-an-astrologer.
const { Router } = require('express');
const { optAuth, requireUser } = require('../middlewares/auth');
const { validate } = require('../middlewares/validate');
const { limitByAddress } = require('../middlewares/limits');
const { S } = require('../schemas');
const consultations = require('../services/consultationService');
const { ah } = require('../utils/http');

const router = Router();
const questionLimit = limitByAddress('consult', 5, 60 * 60 * 1000);

router.post('/api/consultations', optAuth, validate(S.createConsult), questionLimit, ah(async (req, res) => {
  const consultationId = await consultations.createConsultation(req.body, req.uid || null);
  res.status(201).json({ data: { id: consultationId } });
}));

router.get('/api/consultations', requireUser, ah(async (req, res) => {
  res.json({ data: await consultations.listForUser(req.user.id) });
}));

module.exports = router;
