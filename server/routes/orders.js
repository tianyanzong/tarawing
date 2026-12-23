'use strict';
// Pricing, orders and manual QR payment submission.
const { Router } = require('express');
const { optAuth, requireActive } = require('../middlewares/auth');
const { validate } = require('../middlewares/validate');
const { limitRequests } = require('../middlewares/limits');
const { S } = require('../schemas');
const orders = require('../services/orderService');
const { getMembershipOffer } = require('../services/membershipSettingsService');
const { priceTableFor } = require('../services/pricingService');
const settings = require('../services/settingsService');
const { cardPaymentsAvailable } = require('../services/stripeSettingsService');
const { ah, readPage } = require('../utils/http');

const router = Router();
const orderLimit = limitRequests('order', 30, 10 * 60 * 1000);

router.get('/api/pricing', optAuth, ah(async (req, res) => {
  const pricing = {
    ...await settings.getPricing(), membership: await getMembershipOffer(), cardPayments: await cardPaymentsAvailable(),
  };
  // A signed-in customer also sees what their membership level pays.
  res.json({ data: req.uid ? { ...pricing, member: await priceTableFor(req.uid) } : pricing });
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

router.post('/api/payments/notify/:channel', ah(async (req, res) => {
  res.status(501).json({ error: `Automatic payment confirmation for channel "${req.params.channel}" is not configured. QR payments are verified manually in Admin > Orders.` });
}));

module.exports = router;
