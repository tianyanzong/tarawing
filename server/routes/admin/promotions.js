'use strict';
// Promotions (the same permission as prices) and the coupons of one customer (users).
const { Router } = require('express');
const { requirePerm } = require('../../middlewares/auth');
const { validate } = require('../../middlewares/validate');
const { S } = require('../../schemas');
const coupons = require('../../services/couponService');
const promotions = require('../../services/promotionService');
const { ah } = require('../../utils/http');

const router = Router();

router.get('/api/admin/promotions', requirePerm('settings'), ah(async (_req, res) => {
  const [list, settings] = await Promise.all([promotions.listPromotions(), promotions.getPromotionSettings()]);
  res.json({ data: { promotions: list, settings } });
}));

router.post('/api/admin/promotions', requirePerm('settings'), validate(S.createPromotion), ah(async (req, res) => {
  res.status(201).json({ data: await promotions.createPromotion(req.body, req.admin) });
}));

router.put('/api/admin/promotion-settings', requirePerm('settings'), validate(S.promotionSettings), ah(async (req, res) => {
  res.json({ data: await promotions.savePromotionSettings(req.body, req.admin) });
}));

router.get('/api/admin/promotion-results', requirePerm('settings'), validate(S.promotionResults, 'query'), ah(async (req, res) => {
  res.json({ data: await promotions.getResultsFor(req.admin, req.validQuery) });
}));

router.put('/api/admin/promotions/:id', requirePerm('settings'), validate(S.changePromotion), ah(async (req, res) => {
  res.json({ data: await promotions.changePromotion(req.params.id, req.body, req.admin) });
}));

router.get('/api/admin/promotions/:id/codes', requirePerm('settings'), ah(async (req, res) => {
  res.json({ data: await promotions.listCodes(req.params.id) });
}));

router.get('/api/admin/users/:id/coupons', requirePerm('users'), ah(async (req, res) => {
  res.json({ data: await coupons.getForAdmin(req.params.id) });
}));

router.post('/api/admin/users/:id/coupons', requirePerm('users'), validate(S.giveCoupon), ah(async (req, res) => {
  res.status(201).json({ data: await coupons.giveByAdmin(req.params.id, req.body, req.admin) });
}));

router.delete('/api/admin/users/:id/coupons/:couponId', requirePerm('users'), ah(async (req, res) => {
  res.json({ data: await coupons.cancelByAdmin(req.params.id, req.params.couponId, req.admin) });
}));

module.exports = router;
