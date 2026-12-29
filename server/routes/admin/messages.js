'use strict';
// Messages written by an admin, shown under the customers' bell. One to everybody is for super admins.
const { Router } = require('express');
const { requirePerm, requireSuper } = require('../../middlewares/auth');
const { validate } = require('../../middlewares/validate');
const { S } = require('../../schemas');
const messages = require('../../services/adminMessageService');
const { ah } = require('../../utils/http');

const router = Router();

router.get('/api/admin/messages', requirePerm('users'), ah(async (_req, res) => {
  res.json({ data: await messages.listMessages() });
}));

router.post('/api/admin/messages', requireSuper, validate(S.adminMessage), ah(async (req, res) => {
  res.status(201).json({ data: await messages.sendToAll(req.body, req.admin) });
}));

router.post('/api/admin/users/:id/message', requirePerm('users'), validate(S.adminMessage), ah(async (req, res) => {
  res.status(201).json({ data: await messages.sendToOne(req.params.id, req.body, req.admin) });
}));

router.delete('/api/admin/messages/:id', requirePerm('users'), ah(async (req, res) => {
  res.json({ data: await messages.withdraw(req.params.id, req.admin) });
}));

module.exports = router;
