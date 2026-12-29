'use strict';
// What people send about their own account.
const { z } = require('zod');

// Guessed first by anyone trying one password on many accounts.
const COMMON_PASSWORDS = new Set([
  '00000000', '11111111', '12345678', '123456789', '1234567890', '1q2w3e4r', '87654321', '88888888',
  'abc12345', 'asdfghjk', 'football', 'iloveyou', 'password', 'password1', 'password123', 'princess',
  'qwerty123', 'qwertyui', 'sunshine', 'tarawing',
]);
// For passwords being set. Sign-in does not apply it, so older ones keep working.
const newPassword = z.string().min(8).max(100)
  .refine((value) => !COMMON_PASSWORDS.has(value.toLowerCase()), { message: 'This password is too common.' });

module.exports = {
  // The newest notice the customer has seen: one that arrived since stays unread.
  noticesRead: z.object({ until: z.string().datetime() }).strict(),
  register: z.object({
    name: z.string().min(1).max(80),
    email: z.string().email(),
    password: newPassword,
    // From an invitation link; one nobody knows is passed over.
    invite: z.string().trim().max(40).optional(),
  }),
  login: z.object({
    email: z.string().email(),
    password: z.string().min(1),
  }),
  updateProfile: z.object({
    name: z.string().min(1).max(80).optional(),
    email: z.string().email().optional(),
    // Required by the service when the email address changes.
    currentPassword: z.string().max(100).optional(),
  }),
  changePassword: z.object({
    currentPassword: z.string().min(1),
    newPassword,
  }),
  deleteAccount: z.object({ currentPassword: z.string().min(1).max(100) }),
  forgotPassword: z.object({
    email: z.string().email(),
  }),
  resetPassword: z.object({
    token: z.string().min(32).max(256),
    newPassword,
  }),
  verifyEmail: z.object({
    token: z.string().min(32).max(256),
  }),
  resendVerification: z.object({
    email: z.string().email(),
  }),
};
