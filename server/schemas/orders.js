'use strict';
// Orders, payments, refunds and memberships.
const { z } = require('zod');
const { PAID_LEVELS, PERIODS } = require('../domain/membership');

module.exports = {
  // tier, not productCode: the price is looked up server-side from the
  // reading's category + the live settings.pricing blob, never supplied
  // by the client. See paymentService.priceCentsIn.
  // Deep Insights is sold; a detailed report is sold once the account's free days are over.
  createOrder: z.object({
    readingId: z.string().min(1),
    tier: z.enum(['detail', 'deep_insights']),
  }),
  submitPayment: z.object({
    paymentMethodId: z.string().min(1).max(80),
    paymentReference: z.string().trim().max(80).optional(),
  }),
  rejectPayment: z.object({
    reason: z.string().trim().max(300).optional(),
  }),
  requestRefund: z.object({
    reason: z.string().trim().max(500).optional(),
  }),
  declineRefund: z.object({
    reason: z.string().trim().min(1, 'Write a reason: the customer sees it.').max(300),
  }),
  buyMembership: z.object({ level: z.enum(PAID_LEVELS), period: z.enum(PERIODS) }).strict(),
  grantMembership: z.object({
    level: z.enum(PAID_LEVELS),
    days: z.number().int().min(1).max(3650),
  }).strict(),
};
