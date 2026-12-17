'use strict';
const bcrypt = require('bcryptjs');
const { db, id, now } = require('../db');
const usersRepo = require('../repositories/users');
const { signUserToken } = require('../middlewares/auth');
const { HttpError } = require('../utils/http');
const {
  queueAuthEmail, reportVerificationFailure, sendUserVerificationEmail,
} = require('./accountMailService');
const { consumeAuthToken, createAuthToken, invalidateAuthTokens } = require('./authTokenService');
const { selectEmailTemplate, sendPasswordResetEmail } = require('./mailService');
const { getSiteSettings } = require('./settingsService');

function withoutPassword(user) {
  const { password: _password, token_version: _version, ...safe } = user;
  return safe;
}

async function register({ name, email, password }) {
  const normalizedEmail = email.toLowerCase();
  if (await usersRepo.findIdByEmail(db, normalizedEmail)) {
    throw new HttpError(409, 'An account with this email already exists.');
  }
  const passwordHash = await bcrypt.hash(password, 10);
  const userId = id('usr');
  await usersRepo.insertUser(db, { id: userId, name, email: normalizedEmail, passwordHash, at: now() });
  const user = await usersRepo.findProfileById(db, userId);
  const settings = await getSiteSettings();
  let verificationEmailSent = false;
  try {
    verificationEmailSent = await sendUserVerificationEmail(user, settings);
  } catch (err) {
    await reportVerificationFailure(
      'Registration verification email failed', 'Could not persist verification email error log',
      user.id, 'registration', err,
    );
  }

  if (settings.requireEmailVerification === true) {
    return { user, verificationRequired: true, verificationEmailSent };
  }
  return { user, token: signUserToken(user), verificationRequired: false, verificationEmailSent };
}

async function login({ email, password }) {
  const user = await usersRepo.findByEmail(db, email.toLowerCase());
  if (!user || !(await bcrypt.compare(password, user.password))) {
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
  return { user: withoutPassword(user), token: signUserToken(user) };
}

async function updateProfile(user, { name, email, currentPassword }) {
  if (!name && !email) throw new HttpError(400, 'Nothing to update.');
  const nextEmail = email ? email.toLowerCase() : null;
  const emailChanged = !!nextEmail && nextEmail !== user.email;
  // The address receives password resets, so a sign-in alone may not move it.
  if (emailChanged) {
    if (!currentPassword) throw new HttpError(400, 'Enter your current password to change the email address.');
    if (!(await bcrypt.compare(currentPassword, user.password))) {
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
    try {
      await sendUserVerificationEmail(updated, await getSiteSettings());
    } catch (err) {
      await reportVerificationFailure(
        'Email-change verification email failed', 'Could not persist email-change verification error log',
        updated.id, 'email_change', err,
      );
    }
  }
  return updated;
}

async function changePassword(user, { currentPassword, newPassword }) {
  if (!(await bcrypt.compare(currentPassword, user.password))) {
    throw new HttpError(401, 'Current password is incorrect.');
  }
  const updated = await usersRepo.updatePassword(db, user.id, await bcrypt.hash(newPassword, 10), now());
  await invalidateAuthTokens(db, user.id, 'password_reset');
  // The session making the change carries on with a token for the new password.
  return { token: signUserToken(updated) };
}

async function requestPasswordReset(email) {
  const user = await usersRepo.findByEmail(db, email.toLowerCase());
  const settings = await getSiteSettings();
  if (!user || !settings.smtp?.enabled) return;
  queueAuthEmail(async () => {
    const { token } = await createAuthToken(db, user.id, 'password_reset');
    await sendPasswordResetEmail(
      settings.smtp,
      user.email,
      token,
      undefined,
      selectEmailTemplate(settings.emailTemplates, 'password_reset'),
    );
  }, 'Password-reset email failed', { userId: user.id, eventType: 'email.password_reset.error' });
}

async function resetPassword({ token, newPassword }) {
  const user = await consumeAuthToken(db, token, 'password_reset');
  if (!user) throw new HttpError(400, 'This reset link is invalid or has expired.');
  await usersRepo.resetPassword(db, user.id, await bcrypt.hash(newPassword, 10), now());
}

async function verifyEmail(token) {
  const user = await consumeAuthToken(db, token, 'email_verification');
  if (!user) throw new HttpError(400, 'This verification link is invalid or has expired.');
  await usersRepo.markEmailVerified(db, user.id, now());
}

async function resendVerification(email) {
  const user = await usersRepo.findProfileByEmail(db, email.toLowerCase());
  if (!user || user.email_verified_at) return;
  queueAuthEmail(async () => {
    await sendUserVerificationEmail(user, await getSiteSettings());
  }, 'Resend verification email failed', { userId: user.id, eventType: 'email.verification.error' });
}

module.exports = {
  changePassword, login, register, requestPasswordReset, resendVerification,
  resetPassword, updateProfile, verifyEmail, withoutPassword,
};
