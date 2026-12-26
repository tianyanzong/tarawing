'use strict';
const { z } = require('zod');
const { isValidTimeZone } = require('../domain/astrology/timezone');
const { imageId, parseUpload } = require('../domain/paymentImage');
const { PAID_LEVELS, PERIODS, productKeys } = require('../domain/membership');
const { CATEGORIES, LAUNCH_CATEGORIES, READING_TYPES, REQUESTED_TYPES } = require('../domain/readingTypes');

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

// The charts are calculated on the request itself, and for far years that takes
// minutes, during which nobody else is answered.
const CHART_YEARS = { first: 1800, last: 2200 };
// Round-tripping through Date rejects impossible dates such as 1992-02-30,
// which Date.UTC would otherwise silently roll into the next month.
// Times are stored as text in this one form, so a search must use it too.
const storedTime = z.string().datetime({ offset: true }).transform((value) => new Date(value).toISOString());
const calendarDate = z.string().refine((value) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day;
}, { message: 'Birth date must be a real date in YYYY-MM-DD format.' }).refine((value) => {
  const year = Number(value.slice(0, 4));
  return year >= CHART_YEARS.first && year <= CHART_YEARS.last;
}, { message: `The year must be from ${CHART_YEARS.first} to ${CHART_YEARS.last}.` });
const clockTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Birth time must be HH:mm (24-hour).');
// Real-world UTC offsets span UTC-12:00 to UTC+14:00.
const utcOffsetMinutes = z.number().int().min(-720).max(840);

// One person's birth data; the second person in synastry is checked alike.
const birthPlaceAndTime = {
  birthTime: clockTime.optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  timeZone: z.string().max(64).refine(isValidTimeZone, 'Unknown time zone.').optional(),
  timezoneOffsetMinutes: utcOffsetMinutes.optional(),
};
// Guessed first by anyone trying one password on many accounts.
const COMMON_PASSWORDS = new Set([
  '00000000', '11111111', '12345678', '123456789', '1234567890', '1q2w3e4r', '87654321', '88888888',
  'abc12345', 'asdfghjk', 'football', 'iloveyou', 'password', 'password1', 'password123', 'princess',
  'qwerty123', 'qwertyui', 'sunshine', 'tarawing',
]);
// For passwords being set. Sign-in does not apply it, so older ones keep working.
const newPassword = z.string().min(8).max(100)
  .refine((value) => !COMMON_PASSWORDS.has(value.toLowerCase()), { message: 'This password is too common.' });
// Admin sign-ins reach every customer record. Existing passwords keep working.
const adminPassword = z.string().min(12).max(100);
// Six digits from an authenticator, or a recovery code.
const oneTimeCode = z.string().trim().min(6).max(20);
const personName = z.string().trim().max(40).optional();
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

const S = {
  register: z.object({
    name: z.string().min(1).max(80),
    email: z.string().email(),
    password: newPassword,
  }),
  login: z.object({
    email: z.string().email(),
    password: z.string().min(1),
  }),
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
  idParam: z.object({ id: z.string().min(1) }),
  updateProfile: z.object({
    name: z.string().min(1).max(80).optional(),
    email: z.string().email().optional(),
    // Required by the service when the email address changes.
    currentPassword: z.string().max(100).optional(),
  }),
  adminChangePassword: z.object({
    currentPassword: z.string().min(1).max(100),
    newPassword: adminPassword,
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
  smtpTest: z.object({
    to: z.string().email(),
  }),
  track: z.object({
    path: z.string().min(1).max(200),
    referrer: z.string().max(300).optional(),
  }),
  visitorsQuery: z.object({
    days: z.coerce.number().int().min(1).max(365).default(30),
  }),
  aiUsageQuery: z.object({
    days: z.coerce.number().int().min(1).max(365).default(30),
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

  placeQuery: z.object({ q: z.string().trim().min(1).max(60) }),
  readingsQuery: z.object({
    q: z.string().trim().max(200).optional(),
    type: z.enum(Object.keys(READING_TYPES)).optional(),
    from: storedTime.optional(),
    to: storedTime.optional(),
  }),
  dailyCardQuery: z.object({ date: calendarDate }),
  drawDailyCard: z.object({
    date: calendarDate,
    topic: z.enum(['relationships', 'career', 'money']).optional(),
  }),
  saveOutcome: z.object({ note: z.string().max(1000) }),

  createReading: z.object({
    type: z.enum(REQUESTED_TYPES),
    question: z.string().max(500).optional(),
    // Note: no `deck` field. Single-card draws use `type` itself as the
    // deck name ('tarot'/'playing_cards'); Sacred Layout
    // spreads each have exactly one correct deck, enforced server-side in
    // cardService.SPREAD_DECK — never client-selectable.
    // Astrology natal chart
    birthDate: calendarDate.optional(),
    birthPlace: z.string().max(200).optional(),
    ...birthPlaceAndTime,
    // Transits
    transitDate: calendarDate.optional(),
    transitTime: clockTime.optional(),
    // Synastry
    name: personName,
    partner: z.object({ name: personName, birthDate: calendarDate, ...birthPlaceAndTime }).optional(),
    // Chosen by the browser for one draw; asking again with it gives the same reading.
    requestId: z.string().uuid().optional(),
    // SHA-256 of the visitor's draw gesture; mixed into the shuffle seed.
    entropy: z.string().regex(/^[0-9a-f]{64}$/, 'Entropy must be 64 lowercase hex characters.').optional(),
  }),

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
  exportPdfQuery: z.object({
    tier: z.enum(['detail', 'deep_insights']).default('detail'),
  }),

  createConsult: z.object({ question: z.string().trim().min(1).max(1000) }),
  consultReply: z.object({ reply: z.string().trim().min(1).max(4000) }),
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
  }).strict(),
  buyMembership: z.object({ level: z.enum(PAID_LEVELS), period: z.enum(PERIODS) }).strict(),
  grantMembership: z.object({
    level: z.enum(PAID_LEVELS),
    days: z.number().int().min(1).max(3650),
  }).strict(),

  articleSave: z.object({
    id: z.string().optional(),
    title: z.string().min(1).max(200),
    slug: z.string().min(1).max(200),
    category: z.string().min(1).max(60),
    body: z.string().min(1),
    published: z.boolean().default(true),
  }),
  faqSave: z.object({
    question: z.string().min(1),
    answer: z.string().min(1),
    category: z.string().default('general'),
    sortOrder: z.number().int().min(-1_000_000).max(1_000_000).default(0),
  }),
  saveAiText: z.object({ text: z.string().min(1) }),
  askFollowUp: z.object({ question: z.string().trim().min(1).max(500) }),
  readingNotes: z.object({ notes: z.string().max(10_000).default('') }),
  userRole: z.object({ role: z.enum(['normal', 'banned_temp', 'banned_perm']) }),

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
  // A setting that is not listed is refused: one saved unseen would also miss the
  // question whether it needs a super admin (services/sensitiveSettings.js).
  }).strict(),
};

module.exports = { S, REQUESTED_TYPES, AI_ADAPTERS };
