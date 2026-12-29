'use strict';
// Everything saved in Admin > Settings.
const { z } = require('zod');
const { PAID_LEVELS, productKeys } = require('../domain/membership');
const { NOTICES, unknownPlaceholders } = require('../domain/notices');
const { imageId, parseUpload } = require('../domain/paymentImage');
const { CATEGORIES, LAUNCH_CATEGORIES } = require('../domain/readingTypes');

const AI_ADAPTERS = ['anthropic', 'openai', 'deepseek', 'openai_compatible'];
const httpsUrl = z.string().url().refine((value) => value.startsWith('https://'), {
  message: 'Base URL must use HTTPS.',
});
const qrImage = z.string()
  .max(1_500_000)
  .refine(
    (value) => value === '' || !!imageId(value) || !!parseUpload(value),
    { message: 'QR image must be a PNG, JPEG, or WebP data URL, or one already saved.' },
  );
const publicSiteUrl = z.string().url().refine(
  (value) => ['http:', 'https:'].includes(new URL(value).protocol),
  { message: 'Public site URL must use HTTP or HTTPS.' },
);
const optionalEmail = z.union([z.literal(''), z.string().email()]);
const templateStatus = z.enum(['enabled', 'disabled']);
const templateTimestamp = z.string().datetime();
const emailTemplate = z.object({
  id: z.string().min(1).max(80),
  name: z.string().min(1).max(120),
  kind: z.enum([
    'email_verification', 'password_reset', 'report_ready',
    'membership_reminder', 'trial_reminder', 'membership_ended', 'trial_ended',
  ]),
  status: templateStatus,
  subject: z.string().min(1).max(200),
  body: z.string().min(1).max(20_000),
  createdAt: templateTimestamp,
  updatedAt: templateTimestamp,
});
const pdfTemplate = z.object({
  id: z.string().min(1).max(80),
  name: z.string().min(1).max(120),
  kind: z.enum(['detail', 'deep_insights']),
  status: templateStatus,
  content: z.string().min(1).max(100_000),
  createdAt: templateTimestamp,
  updatedAt: templateTimestamp,
});
// Only the texts an admin has changed; a notice without one uses the built-in text.
const notificationTemplate = z.object({
  kind: z.enum(Object.keys(NOTICES)),
  title: z.string().trim().min(1).max(100),
  message: z.string().trim().min(1).max(1000),
  updatedAt: templateTimestamp,
}).strict().superRefine((value, ctx) => {
  const [unknown] = unknownPlaceholders(value.kind, value);
  if (unknown) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom, path: ['message'],
      message: `"${NOTICES[value.kind].label}" has no placeholder ${unknown}.`,
    });
  }
});
const notificationTemplates = z.array(notificationTemplate).max(Object.keys(NOTICES).length).refine(
  (rows) => new Set(rows.map((row) => row.kind)).size === rows.length,
  { message: 'A notification has more than one text.' },
);
const freeformTemplate = z.object({
  id: z.string().min(1).max(80),
  name: z.string().min(1).max(120),
  subject: z.string().min(1).max(200),
  body: z.string().min(1).max(20_000),
  createdAt: templateTimestamp,
  updatedAt: templateTimestamp,
});
const aiEndpoint = z.object({
  id: z.string().min(1).max(80),
  name: z.string().min(1).max(80),
  adapter: z.enum(AI_ADAPTERS),
  model: z.string().min(1).max(160),
  baseUrl: httpsUrl.optional(),
  apiKey: z.string().max(4096).optional(),
  hasApiKey: z.boolean().optional(),
  enabled: z.boolean(),
  order: z.number().int().min(0),
}).superRefine((value, ctx) => {
  if (value.adapter === 'openai_compatible' && !value.baseUrl) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['baseUrl'],
      message: 'A custom HTTPS base URL is required for OpenAI-compatible providers.',
    });
  }
});
const paymentMethod = z.object({
  id: z.string().min(1).max(80),
  name: z.string().min(1).max(80),
  enabled: z.boolean(),
  qrImage: qrImage.optional().default(''),
  order: z.number().int().min(0),
});
const smtpSettings = z.object({
  enabled: z.boolean(),
  host: z.string().max(255),
  port: z.number().int().min(1).max(65535),
  secure: z.boolean(),
  username: z.string().max(255),
  password: z.string().max(4096).optional(),
  hasPassword: z.boolean().optional(),
  fromName: z.string().min(1).max(120),
  fromEmail: optionalEmail,
  replyTo: optionalEmail,
  publicSiteUrl,
}).superRefine((value, ctx) => {
  if (value.enabled && !value.host) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['host'], message: 'SMTP host is required when email is enabled.' });
  }
  if (value.enabled && !value.fromEmail) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['fromEmail'], message: 'From email is required when email is enabled.' });
  }
});
const price = z.object({ detail: z.number().int().min(0), deepInsights: z.number().int().min(0) });
const membershipCents = z.number().int().min(0).max(10_000_00);
// One row for each product; a product left out has no discount.
const discountRow = z.object({
  product: z.enum(productKeys()),
  advanced: z.number().int().min(0).max(100),
  vip: z.number().int().min(0).max(100),
}).strict();
const discountTable = z.array(discountRow).max(productKeys().length).refine(
  (rows) => new Set(rows.map((row) => row.product)).size === rows.length,
  { message: 'A product has more than one discount row.' },
);

module.exports = {
  // Stored as one JSON value (see db/seed/settings.js), so a new field needs no
  // migration, but it must be listed here.
  siteSettings: z.object({
    // The version these changes were made to; an older one than the stored is refused.
    version: z.number().int().min(1).optional(),
    // Only for a change that needs it; the route takes it out before saving.
    currentPassword: z.string().max(100).optional(),
    siteName: z.string().min(1).max(100).optional(),
    tagline: z.string().max(200).optional(),
    donationEnabled: z.boolean().optional(),
    donationMessage: z.string().max(1000).optional(),
    supportEmail: z.string().email().optional(),
    adminNotifyEmail: optionalEmail.optional(),
    requireEmailVerification: z.boolean().optional(),
    // Later categories are optional, so that saves made before they existed stay valid.
    pricing: z.object(Object.fromEntries(CATEGORIES.map(
      (category) => [category, LAUNCH_CATEGORIES.includes(category) ? price : price.optional()],
    ))).optional(),
    aiMechanism: z.object({
      autoGenerateOnPayment: z.boolean(),
      endpoints: z.array(aiEndpoint).max(20).optional(),
    }).optional(),
    paymentMethods: z.array(paymentMethod).max(20).optional(),
    smtp: smtpSettings.optional(),
    emailTemplates: z.array(emailTemplate).max(100).optional(),
    pdfTemplates: z.array(pdfTemplate).max(100).optional(),
    freeformTemplates: z.array(freeformTemplate).max(100).optional(),
    notificationTemplates: notificationTemplates.optional(),
  // A setting that is not listed is refused: one saved unseen would also miss the
  // question whether it needs a super admin (services/sensitiveSettings.js).
  }).strict(),
  smtpTest: z.object({
    to: z.string().email(),
  }),
  featureSwitches: z.object({ consultationsEnabled: z.boolean() }),
  membershipSettings: z.object({
    trialDays: z.number().int().min(1).max(60),
    trialLevel: z.enum(PAID_LEVELS),
    detailFreeDays: z.number().int().min(0).max(3650),
    consultationCents: membershipCents,
    plans: z.object({
      advanced: z.object({ monthlyCents: membershipCents, yearlyCents: membershipCents }).strict(),
      vip: z.object({ monthlyCents: membershipCents, yearlyCents: membershipCents }).strict(),
    }).strict(),
    discounts: discountTable,
  }).strict(),
  stripeSettings: z.object({
    enabled: z.boolean(),
    mode: z.enum(['test', 'live']),
    // Blank keeps the stored key; a key is never sent back.
    secretKey: z.string().trim().max(300).optional(),
    webhookSecret: z.string().trim().max(300).optional(),
    // The accounts that may pay with test cards; left out, the saved list stays.
    testEmails: z.array(z.string().trim().toLowerCase().email()).max(20).optional(),
  }).strict(),
};
