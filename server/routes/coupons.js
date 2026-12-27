'use strict';
// A customer's coupons and invitation, and discount codes on an order not paid yet.
const { Router } = require('express');
const { requireActive } = require('../middlewares/auth');
const { limitRequests } = require('../middlewares/limits');
const { validate } = require('../middlewares/validate');
const { S } = require('../schemas');
const coupons = require('../services/couponService');
const promoOrders = require('../services/promoOrderService');
const referrals = require('../services/referralService');
const { ah } = require('../utils/http');

const router = Router();
// Counts wrong codes too, so codes cannot be guessed.
const codeLimit = limitRequests('promo-code', 30, 10 * 60 * 1000);
const orderLimit = limitRequests('order-offers', 120, 10 * 60 * 1000);

router.get('/api/coupons', requireActive, ah(async (req, res) => {
  res.json({ data: await referrals.getCouponPage(req.user.id) });
}));

router.post('/api/coupons', requireActive, validate(S.promoCode), codeLimit, ah(async (req, res) => {
  res.json({ data: await coupons.addCode(req.user.id, req.body) });
}));

router.get('/api/orders/:id/offers', requireActive, orderLimit, ah(async (req, res) => {
  res.json({ data: await promoOrders.getOffers(req.params.id, req.user.id) });
}));

router.put('/api/orders/:id/code', requireActive, validate(S.promoCode), codeLimit, ah(async (req, res) => {
  res.json({ data: await promoOrders.applyCode(req.params.id, req.user.id, req.body) });
}));

router.delete('/api/orders/:id/code', requireActive, orderLimit, ah(async (req, res) => {
  res.json({ data: await promoOrders.removeCode(req.params.id, req.user.id) });
}));

router.post('/api/orders/:id/confirm-free', requireActive, orderLimit, ah(async (req, res) => {
  res.json({ data: await promoOrders.confirmFree(req.params.id, req.user.id) });
}));

module.exports = router;
