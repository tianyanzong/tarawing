'use strict';
// A free written question to the site. Closed until a super admin opens it.
const { Router } = require('express');
const { requireActive, requireUser } = require('../middlewares/auth');
const { validate } = require('../middlewares/validate');
const { limitByAddress } = require('../middlewares/limits');
const { S } = require('../schemas');
const consultations = require('../services/consultationService');
const { ah } = require('../utils/http');

const router = Router();
const questionLimit = limitByAddress('consult', 5, 60 * 60 * 1000);

router.post('/api/consultations', requireActive, validate(S.createConsult), questionLimit, ah(async (req, res) => {
  const consultationId = await consultations.createConsultation(req.body, req.user);
  res.status(201).json({ data: { id: consultationId } });
}));

router.get('/api/consultations', requireUser, ah(async (req, res) => {
  res.json({ data: await consultations.listForUser(req.user.id) });
}));

module.exports = router;
