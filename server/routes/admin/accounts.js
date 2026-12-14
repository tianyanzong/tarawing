'use strict';
const { Router } = require('express');
const { authRateLimit, requireAdmin, requireSuper } = require('../../middlewares/auth');
const { validate } = require('../../middlewares/validate');
const { S } = require('../../schemas');
const adminAccounts = require('../../services/adminAccountService');
const { ah } = require('../../utils/http');

const router = Router();

router.post('/api/admin/login', authRateLimit, validate(S.adminLogin), ah(async (req, res) => {
  res.json({ data: await adminAccounts.login(req.body) });
}));

router.get('/api/admin/me', requireAdmin, ah(async (req, res) => res.json({ data: req.admin })));

router.post('/api/admin/change-password', requireAdmin, authRateLimit, validate(S.adminChangePassword), ah(async (req, res) => {
  res.json({ data: await adminAccounts.changePassword(req.admin, req.body) });
}));

router.get('/api/admin/admins', requireSuper, ah(async (_req, res) => {
  res.json({ data: await adminAccounts.listAdmins() });
}));

router.post('/api/admin/admins', requireSuper, validate(S.adminCreate), ah(async (req, res) => {
  res.status(201).json({ data: await adminAccounts.createAdmin(req.body) });
}));

router.delete('/api/admin/admins/:id', requireSuper, ah(async (req, res) => {
  await adminAccounts.deleteAdmin(req.params.id, req.admin);
  res.json({ data: { deleted: true } });
}));

module.exports = router;
