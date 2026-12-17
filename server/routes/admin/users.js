'use strict';
const { Router } = require('express');
const { requirePerm } = require('../../middlewares/auth');
const { validate } = require('../../middlewares/validate');
const { S } = require('../../schemas');
const users = require('../../services/adminUserService');
const { ah, readPage } = require('../../utils/http');

const router = Router();

router.get('/api/admin/users', requirePerm('users'), ah(async (req, res) => {
  const { limit, cursor } = readPage(req);
  res.json({ data: await users.listUsers({ q: req.query.q || '', limit, cursor }) });
}));

router.post('/api/admin/users/:id/role', requirePerm('users'), validate(S.userRole), ah(async (req, res) => {
  await users.setUserRole(req.params.id, req.body.role, req.admin);
  res.json({ data: { ok: true } });
}));

router.delete('/api/admin/users/:id', requirePerm('users'), ah(async (req, res) => {
  await users.deleteUser(req.params.id, req.admin);
  res.json({ data: { deleted: true } });
}));

router.post('/api/admin/users/:id/contact', requirePerm('users'), validate(S.contactUser), ah(async (req, res) => {
  await users.contactUser(req.params.id, req.body, req.admin);
  res.json({ data: { sent: true } });
}));

module.exports = router;
