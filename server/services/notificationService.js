'use strict';
const { db } = require('../db');
const notificationsRepo = require('../repositories/notifications');

const listNotifications = (userId) => notificationsRepo.listForUser(db, userId);
const countUnread = async (userId) => (await notificationsRepo.countUnread(db, userId)).c;
const markRead = (notificationId, userId) => notificationsRepo.markRead(db, notificationId, userId);

module.exports = { countUnread, listNotifications, markRead };
