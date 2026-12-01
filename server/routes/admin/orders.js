'use strict';
const { Router } = require('express');
const { requirePerm } = require('../../middlewares/auth');
const payments = require('../../services/paymentVerificationService');
const { ah, readPage } = require('../../utils/http');

const router = Router();

router.get('/api/admin/orders', requirePerm('orders'), ah(async (req, res) => {
  const { limit, cursor } = readPage(req);
  const filters = { status: req.query.status || '', removed: req.query.removed === 'true' };
  res.json({ data: await payments.listOrdersForAdmin({ ...filters, limit, cursor }) });
}));

router.delete('/api/admin/orders/:id', requirePerm('orders'), ah(async (req, res) => {
  await payments.deleteOrder(req.params.id);
  res.json({ data: { deleted: true } });
}));

router.post('/api/admin/orders/:id/restore', requirePerm('orders'), ah(async (req, res) => {
  await payments.restoreOrder(req.params.id);
  res.json({ data: { restored: true } });
}));

router.post('/api/admin/orders/:id/verify-payment', requirePerm('orders'), ah(async (req, res) => {
  res.json({ data: await payments.verifyPayment(req.params.id, req.admin) });
}));

router.post('/api/admin/orders/:id/reject-payment', requirePerm('orders'), ah(async (req, res) => {
  await payments.rejectPayment(req.params.id, req.admin);
  res.json({ data: { rejected: true } });
}));

router.post('/api/admin/orders/:id/refund', requirePerm('orders'), ah(async (req, res) => {
  res.json({ data: await payments.refundPayment(req.params.id, req.admin) });
}));

module.exports = router;
