'use strict';
const { Router } = require('express');
const { requireActive } = require('../middlewares/auth');
const { limitRequests } = require('../middlewares/limits');
const notifications = require('../services/notificationService');
const { ah } = require('../utils/http');

const router = Router();
const readLimit = limitRequests('notification-read', 120, 10 * 60 * 1000);

router.get('/api/notifications', requireActive, ah(async (req, res) => {
  res.json({ data: await notifications.listNotifications(req.user.id) });
}));

router.get('/api/notifications/unread-count', requireActive, ah(async (req, res) => {
  res.json({ data: { count: await notifications.countUnread(req.user.id) } });
}));

router.post('/api/notifications/:id/read', requireActive, readLimit, ah(async (req, res) => {
  await notifications.markRead(req.params.id, req.user.id);
  res.json({ data: { ok: true } });
}));

module.exports = router;
