'use strict';
// The sign-ins of a customer: beginning one, listing them and ending one.
const { db, id, now } = require('../db');
const { deviceName } = require('../domain/deviceName');
const sessionsRepo = require('../repositories/userSessions');
const { HttpError } = require('../utils/http');
const { logger } = require('../utils/logger');
const { SESSION_DAYS, readClaims, signUserToken } = require('../utils/signInTokens');

const oldestOpen = () => new Date(Date.now() - SESSION_DAYS * 24 * 3600 * 1000).toISOString();

/** Records the sign-in and gives its token. */
async function beginSession(user, userAgent) {
  const sessionId = id('ses');
  await sessionsRepo.insertSession(db, {
    id: sessionId, userId: user.id, version: user.token_version || 0, device: deviceName(userAgent), at: now(),
  });
  return signUserToken(user, sessionId);
}

const openSessions = (userId) => sessionsRepo.listOpen(db, userId, oldestOpen());

/** `current` is the one asking. Sign-ins from before the list was kept are not in it. */
async function listSessions(userId, currentId) {
  return (await openSessions(userId)).map((row) => ({ ...row, current: row.id === currentId }));
}

async function endSession(userId, sessionId) {
  const { rowCount } = await sessionsRepo.deleteSession(db, sessionId, userId);
  if (!rowCount) throw new HttpError(404, 'That device is already signed out.');
}

/** Signing out always works for the browser, so a failure here is only logged. */
async function endSessionOf(token) {
  const claims = readClaims(token, 'user');
  if (!claims?.sid) return;
  try {
    await sessionsRepo.deleteSession(db, claims.sid, claims.id);
  } catch (err) {
    logger.error('Could not end a sign-in', { err });
  }
}

module.exports = { beginSession, endSession, endSessionOf, listSessions, openSessions };
