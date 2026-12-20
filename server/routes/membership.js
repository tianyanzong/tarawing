'use strict';
// Membership level, buying one, and the free trial.
const { Router } = require('express');
const { requireActive, requireUser } = require('../middlewares/auth');
const { validate } = require('../middlewares/validate');
const { S } = require('../schemas');
const membership = require('../services/membershipService');
const orders = require('../services/orderService');
const { ah } = require('../utils/http');

const router = Router();

router.get('/api/membership', requireUser, ah(async (req, res) => {
  res.json({ data: await membership.getStatus(req.user.id) });
}));

router.post('/api/membership/orders', requireActive, validate(S.buyMembership), ah(async (req, res) => {
  const { created, order } = await orders.createMembershipOrder(req.body, req.user.id);
  res.status(created ? 201 : 200).json({ data: order });
}));

router.post('/api/membership/trial', requireActive, ah(async (req, res) => {
  res.json({ data: await membership.startTrial(req.user.id) });
}));

module.exports = router;
