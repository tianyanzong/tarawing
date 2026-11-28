'use strict';
// Pricing, orders and manual QR payment submission.
const { Router } = require('express');
const { requireActive } = require('../middlewares/auth');
const { validate } = require('../middlewares/validate');
const { S } = require('../schemas');
const orders = require('../services/orderService');
const settings = require('../services/settingsService');
const { ah, readPage } = require('../utils/http');

const router = Router();

router.get('/api/pricing', ah(async (_req, res) => {
  res.json({ data: await settings.getPricing() });
}));

router.get('/api/orders', requireActive, ah(async (req, res) => {
  res.json({ data: await orders.listOrders(req.user.id, readPage(req)) });
}));

router.post('/api/orders', requireActive, validate(S.createOrder), ah(async (req, res) => {
  const { created, order } = await orders.createOrder(req.body, req.user.id);
  res.status(created ? 201 : 200).json({ data: order });
}));

router.get('/api/orders/:id', requireActive, ah(async (req, res) => {
  res.json({ data: await orders.getOrder(req.params.id, req.user.id) });
}));

router.post('/api/orders/:id/submit-payment', requireActive, validate(S.submitPayment), ah(async (req, res) => {
  res.json({ data: await orders.submitPayment(req.params.id, req.user.id, req.body.paymentMethodId) });
}));

router.post('/api/payments/notify/:channel', ah(async (req, res) => {
  res.status(501).json({ error: `Automatic payment confirmation for channel "${req.params.channel}" is not configured. QR payments are verified manually in Admin > Orders.` });
}));

router.post('/api/orders/:id/refund', requireActive, ah(async (req, res) => {
  await orders.refundOrder(req.params.id, req.user.id);
  res.json({ data: { refunded: true } });
}));

module.exports = router;
