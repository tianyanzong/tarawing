'use strict';
// Admin sign-ins, admin accounts, and what admins ask or do about customers.
const { z } = require('zod');
const { MESSAGE_PAGES } = require('../domain/messagePages');

// Admin sign-ins reach every customer record. Existing passwords keep working.
const adminPassword = z.string().min(12).max(100);
// Six digits from an authenticator, or a recovery code.
const oneTimeCode = z.string().trim().min(6).max(20);

module.exports = {
  adminLogin: z.object({
    username: z.string().min(1),
    password: z.string().min(1),
    code: oneTimeCode.optional(),
  }),
  adminTwoFactorSetup: z.object({
    currentPassword: z.string().min(1).max(100),
    // Required to replace an authenticator that is already set up.
    code: oneTimeCode.optional(),
  }),
  adminTwoFactorConfirm: z.object({ code: oneTimeCode }),
  adminTwoFactorPolicy: z.object({ required: z.boolean(), code: oneTimeCode }),
  adminCreate: z.object({
    username: z.string().min(3).max(40),
    password: adminPassword,
    role: z.enum(['admin', 'super']).default('admin'),
    permissions: z.array(z.string()).default([]),
    // Of the admin who adds the account; the service asks for it when it is missing.
    currentPassword: z.string().max(100).optional(),
  }),
  confirmedByPassword: z.object({ currentPassword: z.string().max(100).optional() }),
  adminChangePassword: z.object({
    currentPassword: z.string().min(1).max(100),
    newPassword: adminPassword,
  }),
  visitorsQuery: z.object({
    days: z.coerce.number().int().min(1).max(365).default(30),
  }),
  aiUsageQuery: z.object({
    days: z.coerce.number().int().min(1).max(365).default(30),
  }),
  requestStatsQuery: z.object({
    days: z.coerce.number().int().min(1).max(30).default(1),
  }),
  monitorQuery: z.object({
    from: z.string().datetime({ offset: true }).optional(),
    to: z.string().datetime({ offset: true }).optional(),
    eventType: z.string().max(120).optional(),
    limit: z.coerce.number().int().min(1).max(200).default(100),
  }),
  contactUser: z.object({
    subject: z.string().min(1).max(200),
    body: z.string().min(1).max(20_000),
  }),
  // The number tells a repeated click from a second message.
  adminMessage: z.object({
    requestId: z.string().uuid(),
    title: z.string().trim().min(1).max(100),
    message: z.string().trim().min(1).max(1000),
    page: z.enum(Object.keys(MESSAGE_PAGES)),
  }).strict(),
  userRole: z.object({ role: z.enum(['normal', 'banned_temp', 'banned_perm']) }),
};
