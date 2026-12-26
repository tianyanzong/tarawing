'use strict';
const { Router } = require('express');
const {
  authRateLimit, clearAttempts, requireAdmin, requireSuper,
} = require('../../middlewares/auth');
const { limitRequests } = require('../../middlewares/limits');
const { validate } = require('../../middlewares/validate');
const { S } = require('../../schemas');
const adminAccounts = require('../../services/adminAccountService');
const twoFactor = require('../../services/adminTwoFactorService');
const { ah } = require('../../utils/http');
const { clearSession, setSession } = require('../../utils/sessionCookie');

const router = Router();

router.post('/api/admin/login', authRateLimit, validate(S.adminLogin), ah(async (req, res) => {
  const session = await adminAccounts.login(req.body);
  // Being asked for a code is not signing in yet: codes can be guessed too.
  if (session.token) await clearAttempts(req);
  res.json({ data: setSession(res, 'admin', session) });
}));

router.post('/api/admin/logout', (_req, res) => {
  clearSession(res, 'admin');
  res.json({ data: { signedOut: true } });
});

router.post('/api/admin/logout-everywhere', requireAdmin, limitRequests('admin-sign-out', 30, 15 * 60 * 1000), ah(async (req, res) => {
  await adminAccounts.logoutEverywhere(req.admin);
  clearSession(res, 'admin');
  res.json({ data: { signedOut: true } });
}));

router.get('/api/admin/me', requireAdmin, ah(async (req, res) => res.json({ data: req.admin })));

router.post('/api/admin/change-password', requireAdmin, authRateLimit, validate(S.adminChangePassword), ah(async (req, res) => {
  res.json({ data: setSession(res, 'admin', await adminAccounts.changePassword(req.admin, req.body)) });
}));

router.get('/api/admin/2fa', requireAdmin, ah(async (req, res) => {
  res.json({ data: await twoFactor.status(req.admin) });
}));

router.post('/api/admin/2fa/setup', requireAdmin, authRateLimit, validate(S.adminTwoFactorSetup), ah(async (req, res) => {
  res.json({ data: await twoFactor.setup(req.admin, req.body) });
}));

router.post('/api/admin/2fa/confirm', requireAdmin, authRateLimit, validate(S.adminTwoFactorConfirm), ah(async (req, res) => {
  res.json({ data: setSession(res, 'admin', await twoFactor.confirm(req.admin, req.body)) });
}));

router.put('/api/admin/2fa/policy', requireSuper, authRateLimit, validate(S.adminTwoFactorPolicy), ah(async (req, res) => {
  res.json({ data: setSession(res, 'admin', await twoFactor.setRequired(req.admin, req.body)) });
}));

router.post('/api/admin/admins/:id/reset-2fa', requireSuper, validate(S.confirmedByPassword), ah(async (req, res) => {
  await adminAccounts.resetTwoFactor(req.params.id, req.admin, req.body.currentPassword);
  res.json({ data: { reset: true } });
}));

router.get('/api/admin/admins', requireSuper, ah(async (_req, res) => {
  res.json({ data: await adminAccounts.listAdmins() });
}));

router.post('/api/admin/admins', requireSuper, validate(S.adminCreate), ah(async (req, res) => {
  res.status(201).json({ data: await adminAccounts.createAdmin(req.body, req.admin) });
}));

router.delete('/api/admin/admins/:id', requireSuper, validate(S.confirmedByPassword), ah(async (req, res) => {
  await adminAccounts.deleteAdmin(req.params.id, req.admin, req.body.currentPassword);
  res.json({ data: { deleted: true } });
}));

module.exports = router;
