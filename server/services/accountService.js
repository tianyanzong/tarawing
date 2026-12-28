'use strict';
const { db, id, now } = require('../db');
const usersRepo = require('../repositories/users');
const { HttpError } = require('../utils/http');
const { comparePassword, hashPassword, passwordMatches } = require('../utils/passwords');
const { queueAfterResponse, sendUserVerificationEmail } = require('./accountMailService');
const { consumeAuthToken, invalidateAuthTokens } = require('./authTokenService');
const { giveWelcome } = require('./couponService');
const { recordInvitation } = require('./referralService');
const { beginSession } = require('./sessionService');
const { getSiteSettings } = require('./settingsService');

function withoutPassword(user) {
  const { password: _password, token_version: _version, ...safe } = user;
  return safe;
}

async function register({ name, email, password, invite }, userAgent) {
  const normalizedEmail = email.toLowerCase();
  if (await usersRepo.findIdByEmail(db, normalizedEmail)) {
    throw new HttpError(409, 'An account with this email already exists.');
  }
  const passwordHash = await hashPassword(password);
  const userId = id('usr');
  const at = now();
  await db.tx(async (tx) => {
    await usersRepo.insertUser(tx, { id: userId, name, email: normalizedEmail, passwordHash, at });
    await giveWelcome(tx, userId, at);
    await recordInvitation(tx, { friendId: userId, invite, at });
  });
  const user = await usersRepo.findProfileById(db, userId);
  const settings = await getSiteSettings();
  // On its way: a slow mail server never holds up a registration.
  const verificationEmailSent = await sendUserVerificationEmail(user);

  if (settings.requireEmailVerification === true) {
    return { user, verificationRequired: true, verificationEmailSent };
  }
  return { user, token: await beginSession(user, userAgent), verificationRequired: false, verificationEmailSent };
}

async function login({ email, password }, userAgent) {
  const user = await usersRepo.findByEmail(db, email.toLowerCase());
  if (!(await passwordMatches(password, user))) {
    throw new HttpError(401, 'Incorrect email or password.');
  }
  if (['banned_temp', 'banned_perm'].includes(user.role)) {
    throw new HttpError(403, 'This account has been suspended.');
  }
  const settings = await getSiteSettings();
  if (settings.requireEmailVerification === true && !user.email_verified_at) {
    throw new HttpError(403, 'Verify your email before signing in.', { code: 'EMAIL_NOT_VERIFIED' });
  }
  await usersRepo.touchLastActive(db, user.id, now());
  return { user: withoutPassword(user), token: await beginSession(user, userAgent) };
}

async function updateProfile(user, { name, email, currentPassword }) {
  if (!name && !email) throw new HttpError(400, 'Nothing to update.');
  const nextEmail = email ? email.toLowerCase() : null;
  const emailChanged = !!nextEmail && nextEmail !== user.email;
  // The address receives password resets, so a sign-in alone may not move it.
  if (emailChanged) {
    if (!currentPassword) throw new HttpError(400, 'Enter your current password to change the email address.');
    if (!(await comparePassword(currentPassword, user.password))) {
      throw new HttpError(400, 'Current password is incorrect.');
    }
  }
  if (emailChanged && await usersRepo.findOtherIdByEmail(db, nextEmail, user.id)) {
    throw new HttpError(409, 'That email is already in use by another account.');
  }
  await usersRepo.updateProfile(db, user.id, { name: name || null, email: nextEmail, at: now() });
  const updated = await usersRepo.findProfileById(db, user.id);
  if (emailChanged) {
    // Links mailed to the old address must not act on the new one.
    await invalidateAuthTokens(db, user.id, 'password_reset');
    await invalidateAuthTokens(db, user.id, 'email_verification');
    await sendUserVerificationEmail(updated);
  }
  return updated;
}

async function changePassword(user, { currentPassword, newPassword }, userAgent) {
  if (!(await comparePassword(currentPassword, user.password))) {
    throw new HttpError(401, 'Current password is incorrect.');
  }
  const updated = await usersRepo.updatePassword(db, user.id, await hashPassword(newPassword), now());
  await invalidateAuthTokens(db, user.id, 'password_reset');
  // The session making the change carries on with a token for the new password.
  return { token: await beginSession(updated, userAgent) };
}

/** Ends every sign-in, the one asking included: a device that was lost cannot carry on. */
const logoutEverywhere = (user) => usersRepo.endSessions(db, user.id, now());

async function requestPasswordReset(email) {
  const user = await usersRepo.findByEmail(db, email.toLowerCase());
  if (!user) return;
  // Asked for by somebody waiting at the screen: a link that is hours late helps nobody.
  queueAfterResponse('password_reset', user, { maxAttempts: 3 });
}

async function resetPassword({ token, newPassword }) {
  const user = await consumeAuthToken(db, token, 'password_reset');
  if (!user) throw new HttpError(400, 'This reset link is invalid or has expired.');
  await usersRepo.resetPassword(db, user.id, await hashPassword(newPassword), now());
}

async function verifyEmail(token) {
  const user = await consumeAuthToken(db, token, 'email_verification');
  if (!user) throw new HttpError(400, 'This verification link is invalid or has expired.');
  await usersRepo.markEmailVerified(db, user.id, now());
}

async function resendVerification(email) {
  const user = await usersRepo.findProfileByEmail(db, email.toLowerCase());
  if (!user || user.email_verified_at) return;
  queueAfterResponse('verification', user);
}

module.exports = {
  changePassword, login, logoutEverywhere, register, requestPasswordReset, resendVerification,
  resetPassword, updateProfile, verifyEmail, withoutPassword,
};
