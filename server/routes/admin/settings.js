'use strict';
const { Router } = require('express');
const { requirePerm } = require('../../middlewares/auth');
const { validate } = require('../../middlewares/validate');
const { S } = require('../../schemas');
const settings = require('../../services/settingsService');
const { listNotices } = require('../../services/notificationService');
const { ah } = require('../../utils/http');

const router = Router();

router.get('/api/admin/settings', requirePerm('settings'), ah(async (_req, res) => {
  res.json({ data: await settings.getAdminSettings() });
}));

// The notices the site sends, with their built-in words; the changed ones are in the settings.
router.get('/api/admin/notification-texts', requirePerm('settings'), (_req, res) => {
  res.json({ data: listNotices() });
});

router.put('/api/admin/settings', requirePerm('settings'), validate(S.siteSettings), ah(async (req, res) => {
  const { currentPassword, ...incoming } = req.body || {};
  res.json({ data: { settings: await settings.updateSettings(incoming, req.admin, currentPassword) } });
}));

router.post('/api/admin/settings/smtp/test', requirePerm('settings'), validate(S.smtpTest), ah(async (req, res) => {
  await settings.sendSmtpTest(req.body.to, req.admin);
  res.json({ data: { sent: true } });
}));

module.exports = router;
