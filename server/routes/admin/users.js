'use strict';
const { Router } = require('express');
const { requirePerm } = require('../../middlewares/auth');
const { validate } = require('../../middlewares/validate');
const { S } = require('../../schemas');
const users = require('../../services/adminUserService');
const { HttpError, ah, readPage } = require('../../utils/http');

const router = Router();
const ROLES = ['normal', 'banned_temp', 'banned_perm'];

router.get('/api/admin/users', requirePerm('users'), ah(async (req, res) => {
  const { limit, cursor } = readPage(req);
  res.json({ data: await users.listUsers({ q: req.query.q || '', limit, cursor }) });
}));

router.post('/api/admin/users/:id/role', requirePerm('users'), ah(async (req, res) => {
  const role = req.body?.role;
  if (!ROLES.includes(role)) throw new HttpError(400, 'Invalid role.');
  await users.setUserRole(req.params.id, role);
  res.json({ data: { ok: true } });
}));

router.delete('/api/admin/users/:id', requirePerm('users'), ah(async (req, res) => {
  await users.deleteUser(req.params.id);
  res.json({ data: { deleted: true } });
}));

router.post('/api/admin/users/:id/contact', requirePerm('users'), validate(S.contactUser), ah(async (req, res) => {
  await users.contactUser(req.params.id, req.body, req.admin);
  res.json({ data: { sent: true } });
}));

module.exports = router;
