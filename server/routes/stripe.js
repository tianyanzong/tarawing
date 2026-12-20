'use strict';
// Card payments: Stripe's webhook, and sending a customer to Stripe's pages.
const { Router } = require('express');
const { requireActive } = require('../middlewares/auth');
const { limitByAddress } = require('../middlewares/limits');
const { verifySignature } = require('../domain/stripe');
const checkout = require('../services/stripeCheckoutService');
const { processEvent } = require('../services/stripeEventService');
const { getStripeConfig } = require('../services/stripeSettingsService');
const { ah } = require('../utils/http');

const router = Router();
const checkoutLimit = limitByAddress('stripe-checkout', 30, 10 * 60 * 1000);

/*
 * Stripe's webhook is the only thing that pays a card order. The body arrives
 * raw (app.js) because the signature covers its exact bytes; nothing is read
 * from it before the signature checks out. No schema: the signature is the check.
 */
router.post('/api/stripe/webhook', ah(async (req, res) => {
  const { webhookSecret } = await getStripeConfig();
  const valid = Buffer.isBuffer(req.body) && verifySignature({
    payload: req.body,
    header: req.get('stripe-signature'),
    secret: webhookSecret,
    nowSeconds: Math.floor(Date.now() / 1000),
  });
  if (!valid) return res.status(400).json({ error: 'Invalid signature.' });
  let event;
  try {
    event = JSON.parse(req.body.toString('utf8'));
  } catch {
    return res.status(400).json({ error: 'Invalid payload.' });
  }
  await processEvent(event);
  return res.json({ data: { received: true } });
}));

router.post('/api/orders/:id/checkout', requireActive, checkoutLimit, ah(async (req, res) => {
  res.json({ data: await checkout.startCheckout(req.params.id, req.user.id) });
}));

router.post('/api/membership/portal', requireActive, checkoutLimit, ah(async (req, res) => {
  res.json({ data: await checkout.openPortal(req.user.id) });
}));

module.exports = router;
