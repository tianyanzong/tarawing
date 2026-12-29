'use strict';
// Notices in the customer's account, shown under the bell. Every one the site sends by itself is
// sent from here, so that each has a text an admin can change (domain/notices.js). What an admin
// writes by hand is in adminMessageService.
const { db, id, now } = require('../db');
const { listNotices, noticeText } = require('../domain/notices');
const notificationsRepo = require('../repositories/notifications');
const settingsRepo = require('../repositories/settings');

// Where a notice leads. Always a page of this site.
const NOTICE_LINK = {
  reading: (readingId) => `/readings/${readingId}`,
  deepInsights: (readingId) => `/readings/${readingId}#deep-insights`,
  questions: '/dashboard?tab=questions',
  consultation: (consultationId) => `/dashboard?tab=questions#question-${consultationId}`,
  orders: '/dashboard?tab=orders',
  coupons: '/dashboard?tab=coupons',
  membership: '/membership',
};

/** The reading an order is for, or else the customer's orders. */
const orderLink = (order) => (order.reading_id ? NOTICE_LINK.reading(order.reading_id) : NOTICE_LINK.orders);

async function sendNotice(database, kind, { userId, variables = {}, link = null, at = now() }) {
  const text = noticeText(kind, variables, await settingsRepo.getNotificationTemplates(database));
  await notificationsRepo.insertNotification(database, { id: id('ntf'), userId, ...text, link, at });
}

const listNotifications = (userId) => notificationsRepo.listForUser(db, userId);
const countUnread = async (userId) => (await notificationsRepo.countUnread(db, userId)).c;
const markRead = (notificationId, userId) => notificationsRepo.markRead(db, notificationId, userId);
const markAllRead = (userId, until) => notificationsRepo.markAllRead(db, userId, until);

module.exports = {
  countUnread, listNotifications, listNotices, markAllRead, markRead, NOTICE_LINK, orderLink, sendNotice,
};
