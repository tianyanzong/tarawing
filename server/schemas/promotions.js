'use strict';
// Discount codes, coupons and invitations.
const { z } = require('zod');
const { PRODUCT_KINDS } = require('../domain/promo');

const instant = z.string().datetime({ offset: true });
const code = z.string().trim().min(1).max(40);
const offer = {
  name: z.string().trim().min(1).max(80),
  percentOff: z.number().int().min(1).max(100).optional(),
  amountOffCents: z.number().int().min(1).max(1_000_000).optional(),
  minCents: z.number().int().min(0).max(1_000_000).default(0),
  products: z.array(z.enum(PRODUCT_KINDS)).max(PRODUCT_KINDS.length).optional(),
  startsAt: instant.optional(),
  // Left out: three months.
  endsAt: instant.optional(),
};
const oneOffer = [
  (value) => (value.percentOff === undefined) !== (value.amountOffCents === undefined),
  { message: 'Give either a percentage or an amount.' },
];
const terms = {
  enabled: z.boolean(),
  amountOffCents: z.number().int().min(1).max(1_000_000),
  minCents: z.number().int().min(0).max(1_000_000),
  validMonths: z.number().int().min(1).max(36),
};

module.exports = {
  promoCode: z.object({ code }).strict(),
  createPromotion: z.object({
    ...offer,
    kind: z.enum(['site', 'single']),
    // Spaces are taken out and letters made capital before it is stored.
    code: z.string().trim().regex(/^[A-Za-z0-9-]{4,24}$/, 'A code is 4 to 24 letters, digits or hyphens.').optional(),
    count: z.number().int().min(1).max(200).default(1),
    maxUses: z.number().int().min(1).max(1_000_000).nullish(),
    oncePerUser: z.boolean().default(false),
    showAtCheckout: z.boolean().default(false),
    channel: z.string().trim().max(60).optional(),
  }).strict().refine(...oneOffer).refine(
    (value) => value.kind === 'site' || !value.code || value.count === 1, { message: 'Several codes cannot have the same text.' },
  ),
  changePromotion: z.object({
    name: offer.name.optional(),
    channel: z.string().trim().max(60).optional(),
    endsAt: instant.optional(),
    showAtCheckout: z.boolean().optional(),
    status: z.enum(['active', 'paused', 'ended']).optional(),
  }).strict().refine((value) => Object.keys(value).length > 0, { message: 'Nothing to change.' }),
  promotionSettings: z.object({
    welcome: z.object(terms).strict(),
    referral: z.object({ ...terms, yearlyLimit: z.number().int().min(1).max(10_000) }).strict(),
  }).strict(),
  promotionResults: z.object({ days: z.coerce.number().int().min(0).max(3650).default(0) }),
  giveCoupon: z.object(offer).strict().refine(...oneOffer),
};
