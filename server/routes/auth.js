'use strict';
const { Router } = require('express');
const {
  authRateLimit, clearAttempts, mailRateLimit, requireActive, requireUser,
} = require('../middlewares/auth');
const { validate } = require('../middlewares/validate');
const { limitRequests } = require('../middlewares/limits');
const { S } = require('../schemas');
const accounts = require('../services/accountService');
const accountData = require('../services/accountDataService');
const sessions = require('../services/sessionService');
const { ah } = require('../utils/http');
const { clearSession, sessionToken, setSession } = require('../utils/sessionCookie');

const router = Router();
// Both routes check the current password, so they also limit guessing.
const linkLimit = limitRequests('email-link', 30, 15 * 60 * 1000);
const accountLimit = limitRequests('account', 30, 15 * 60 * 1000);

router.post('/api/auth/register', authRateLimit, validate(S.register), ah(async (req, res) => {
  res.status(201).json({ data: setSession(res, 'user', await accounts.register(req.body, req.get('user-agent'))) });
}));

router.post('/api/auth/login', authRateLimit, validate(S.login), ah(async (req, res) => {
  const session = await accounts.login(req.body, req.get('user-agent'));
  await clearAttempts(req);
  res.json({ data: setSession(res, 'user', session) });
}));

router.post('/api/auth/logout', ah(async (req, res) => {
  await sessions.endSessionOf(sessionToken(req, 'user'));
  clearSession(res, 'user');
  res.json({ data: { signedOut: true } });
}));

// Open to a suspended account too, like signing out.
router.post('/api/auth/logout-everywhere', requireUser, accountLimit, ah(async (req, res) => {
  await accounts.logoutEverywhere(req.user);
  clearSession(res, 'user');
  res.json({ data: { signedOut: true } });
}));

router.get('/api/auth/sessions', requireUser, ah(async (req, res) => {
  res.json({ data: await sessions.listSessions(req.user.id, req.session.id) });
}));

router.delete('/api/auth/sessions/:id', requireUser, accountLimit, ah(async (req, res) => {
  await sessions.endSession(req.user.id, req.params.id);
  res.json({ data: { signedOut: true } });
}));

router.get('/api/auth/me', requireUser, ah(async (req, res) => {
  res.json({ data: accounts.withoutPassword(req.user) });
}));

router.put('/api/auth/me', requireActive, validate(S.updateProfile), accountLimit, ah(async (req, res) => {
  res.json({ data: await accounts.updateProfile(req.user, req.body) });
}));

router.post('/api/auth/change-password', requireActive, validate(S.changePassword), accountLimit, ah(async (req, res) => {
  res.json({ data: { ok: true, ...setSession(res, 'user', await accounts.changePassword(req.user, req.body, req.get('user-agent'))) } });
}));

router.get('/api/auth/export', requireActive, accountLimit, ah(async (req, res) => {
  res.json({ data: await accountData.exportData(req.user) });
}));

router.post('/api/auth/delete-account', requireActive, validate(S.deleteAccount), accountLimit, ah(async (req, res) => {
  await accountData.deleteAccount(req.user, req.body.currentPassword);
  clearSession(res, 'user');
  res.json({ data: { deleted: true } });
}));

router.post('/api/auth/forgot-password', mailRateLimit, validate(S.forgotPassword), ah(async (req, res) => {
  await accounts.requestPasswordReset(req.body.email);
  res.json({ data: { ok: true, message: 'If that email is registered, a reset link has been sent.' } });
}));

router.post('/api/auth/reset-password', authRateLimit, validate(S.resetPassword), ah(async (req, res) => {
  await accounts.resetPassword(req.body);
  res.json({ data: { ok: true } });
}));

router.post('/api/auth/verify-email', validate(S.verifyEmail), linkLimit, ah(async (req, res) => {
  await accounts.verifyEmail(req.body.token);
  res.json({ data: { verified: true } });
}));

router.post('/api/auth/resend-verification', mailRateLimit, validate(S.resendVerification), ah(async (req, res) => {
  await accounts.resendVerification(req.body.email);
  res.json({ data: { ok: true, message: 'If verification is still needed, a new email has been sent.' } });
}));

module.exports = router;
