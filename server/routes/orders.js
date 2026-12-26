'use strict';
// Pricing, orders and manual QR payment submission.
const { Router } = require('express');
const { optAuth, requireActive } = require('../middlewares/auth');
const { validate } = require('../middlewares/validate');
const { limitRequests } = require('../middlewares/limits');
const { S } = require('../schemas');
const orders = require('../services/orderService');
const refundRequests = require('../services/refundRequestService');
const { getPriceList } = require('../services/pricingService');
const { cardPaymentsAvailable } = require('../services/stripeSettingsService');
const { ah, readPage } = require('../utils/http');

const router = Router();
const orderLimit = limitRequests('order', 30, 10 * 60 * 1000);
// Each request writes to the admin.
const refundLimit = limitRequests('refund-request', 10, 60 * 60 * 1000);

router.get('/api/pricing', optAuth, ah(async (req, res) => {
  const [prices, cardPayments] = await Promise.all([getPriceList(req.uid || null), cardPaymentsAvailable(req.uid || null)]);
  res.json({ data: { ...prices, cardPayments } });
}));

router.get('/api/orders', requireActive, ah(async (req, res) => {
  res.json({ data: await orders.listOrders(req.user.id, readPage(req)) });
}));

router.post('/api/orders', requireActive, validate(S.createOrder), orderLimit, ah(async (req, res) => {
  const { created, order } = await orders.createOrder(req.body, req.user.id);
  res.status(created ? 201 : 200).json({ data: order });
}));

router.get('/api/orders/:id', requireActive, ah(async (req, res) => {
  res.json({ data: await orders.getOrder(req.params.id, req.user.id) });
}));

router.post('/api/orders/:id/submit-payment', requireActive, validate(S.submitPayment), orderLimit, ah(async (req, res) => {
  res.json({ data: await orders.submitPayment(req.params.id, req.user.id, req.body) });
}));

router.post('/api/orders/:id/refund-request', requireActive, validate(S.requestRefund), refundLimit, ah(async (req, res) => {
  res.status(201).json({ data: await refundRequests.requestRefund(req.params.id, req.user.id, req.body) });
}));

router.delete('/api/orders/:id/refund-request', requireActive, refundLimit, ah(async (req, res) => {
  await refundRequests.withdrawRefund(req.params.id, req.user.id);
  res.json({ data: { withdrawn: true } });
}));

router.post('/api/payments/notify/:channel', ah(async (req, res) => {
  res.status(501).json({ error: `Automatic payment confirmation for channel "${req.params.channel}" is not configured. QR payments are verified manually in Admin > Orders.` });
}));

module.exports = router;
